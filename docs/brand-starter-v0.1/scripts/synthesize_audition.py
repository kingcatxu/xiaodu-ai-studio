#!/usr/bin/env python3
"""Small, opt-in Doubao Seed TTS 3.0 audition client (Python standard library).

No arguments or --list: show candidates, never access the network.
--dry-run --voice NAME: inspect a key-free request, never access the network.
--generate --voice NAME: make one explicit API request, without automatic retries.

This client does not grant a commercial voice licence or approve a production voice.
Official protocol: https://docs.volcengine.com/docs/doubao-voice/seed-tts-3-0-http-streaming?lang=zh
"""

from __future__ import annotations

import argparse
import base64
import binascii
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile
from typing import BinaryIO, Iterable
import urllib.error
import urllib.parse
import urllib.request
import uuid


ROOT = Path(__file__).resolve().parents[1]
CONFIG_PATH = ROOT / "config" / "voice_candidates.json"
API_KEY_ENV = "XIAODU_VOLCENGINE_API_KEY"
API_ORIGIN = "https://voice.cn-beijing.volces.com"
MODEL_ID = "doubao-seed-tts-3.0"
FINAL_REASON = "TTS_STREAM_FINAL_REASON_CLOSED"
MAX_TEXT_CHARS = 600  # Local audition limit; deliberately below the provider's limit.
MAX_LINE_BYTES = 16 * 1024 * 1024
MAX_AUDIO_BYTES = 20 * 1024 * 1024
MAX_EVENTS = 5000
VOICE_ALLOWLIST = {
    "multi_female_zhixingnv_v3_uranus_bigtts",
    "multi_female_kefunvsheng_v3_uranus_bigtts",
    "multi_female_wenrouxiaoya_v3_uranus_bigtts",
}
DEFAULT_TEXT = (
    "我是小都，成都的朋友，大家都来听。增值税、企业所得税，按规定缴纳。"
    "先说条件，再说财税。以下数字仅作读音示例，不代表税率："
    "3.5%，2026年，1万零8元。"
)
PLACEHOLDER_RE = re.compile(
    r"\{\{.*?\}\}|\$\{[^}]*\}|\{%.*?%\}|<[^<>\n]+>|"
    r"\{[A-Za-z_\u4e00-\u9fff][A-Za-z_0-9\u4e00-\u9fff]*\}|"
    r"\b(?:TODO|TBD|PLACEHOLDER)\b|待填|待替换",
    re.IGNORECASE | re.DOTALL,
)


class AuditionError(Exception):
    """Expected validation, protocol or transport failure with a safe message."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Never forward an API-key-bearing request to another URL."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise AuditionError("接口返回重定向；已停止，未转发 API Key。")


def load_candidates(path: Path = CONFIG_PATH) -> list[dict]:
    try:
        config = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise AuditionError("无法读取音色候选配置，请检查 config/voice_candidates.json。") from exc
    candidates = config.get("candidates") if isinstance(config, dict) else None
    if not isinstance(candidates, list) or not candidates:
        raise AuditionError("音色候选列表为空或格式错误。")
    seen_ids, seen_keys = set(), set()
    for voice in candidates:
        if not isinstance(voice, dict):
            raise AuditionError("音色候选项必须是对象。")
        voice_id, key = voice.get("voice_id"), voice.get("key")
        if voice_id not in VOICE_ALLOWLIST or voice_id in seen_ids:
            raise AuditionError("候选配置包含重复音色或不在白名单内的音色 ID。")
        if not isinstance(key, str) or not re.fullmatch(r"[a-z][a-z0-9_]{1,39}", key):
            raise AuditionError("候选 key 必须是简短的小写英文标识。")
        if key in seen_keys or not isinstance(voice.get("name"), str):
            raise AuditionError("候选 key 重复或名称缺失。")
        seen_ids.add(voice_id)
        seen_keys.add(key)
    return candidates


def choose_voice(candidates: list[dict], selector: str) -> dict:
    matches = [v for v in candidates if selector in (v["key"], v["name"], v["voice_id"])]
    if len(matches) != 1:
        raise AuditionError("音色未找到或不唯一，请先使用 --list 查看候选 key。")
    return matches[0]


def validate_text(text: str) -> str:
    text = text.strip()
    if not text or len(text) > MAX_TEXT_CHARS:
        raise AuditionError(f"试听文本须为 1–{MAX_TEXT_CHARS} 个字符。")
    if any(ord(c) < 32 and c not in "\n\r\t" for c in text):
        raise AuditionError("试听文本包含不支持的控制字符。")
    if PLACEHOLDER_RE.search(text) or "{{" in text or "${" in text:
        raise AuditionError("试听文本含未替换的模板变量或占位内容，请填写完整后再运行。")
    return text


def build_request(voice: dict, text: str) -> tuple[str, dict]:
    voice_id = voice.get("voice_id")
    if voice_id not in VOICE_ALLOWLIST:
        raise AuditionError("音色不在允许的候选白名单中。")
    url = f"{API_ORIGIN}/api/v3/text-to-speech/{urllib.parse.quote(voice_id, safe='')}/streaming"
    body = {
        "text": validate_text(text),
        "model_id": MODEL_ID,
        "language_code": "zh",
        "output_format": {"format": "mp3", "sample_rate": 24000, "bit_rate": 64000},
        "voice_settings": {"speed": 1.0, "volume": 1.0, "pitch": 0},
        "text_normalization": True,
        "enable_subtitle": True,
        "pronunciation_dictionary": {"tone": ["小都/(xiao3)(du1)"]},
    }
    return url, body


def limited_lines(stream: BinaryIO) -> Iterable[bytes]:
    """Read full JSONL lines even when an HTTP chunk ends in the middle of one."""
    while True:
        line = stream.readline(MAX_LINE_BYTES + 1)
        if not line:
            return
        if len(line) > MAX_LINE_BYTES:
            raise AuditionError("单个响应事件过大，已停止。")
        yield line


def _safe_identifier(value: object) -> str:
    if isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_.:-]{1,120}", value):
        return value
    return "unavailable"


def parse_stream(lines: Iterable[bytes]) -> tuple[bytes, list[dict]]:
    """Validate JSONL events; omit base64 audio from the returned event log.

    Reads through EOF so a later error or an event after a terminal final cannot
    accidentally turn an invalid response into a published audition bundle.
    """
    audio = bytearray()
    events: list[dict] = []
    ready = False
    final = False
    chunk_index = 0
    for raw in lines:
        if len(raw) > MAX_LINE_BYTES:
            raise AuditionError("单个响应事件过大，已停止。")
        if not raw.strip():
            continue
        if len(events) >= MAX_EVENTS:
            raise AuditionError("响应事件数量超过试听限制。")
        try:
            item = json.loads(raw.decode("utf-8"))
        except (UnicodeError, json.JSONDecodeError) as exc:
            raise AuditionError("接口未返回有效 UTF-8 JSONL，未保存音频。") from exc
        if not isinstance(item, dict):
            raise AuditionError("响应事件格式错误，未保存音频。")
        kind = item.get("event")
        if kind == "error":
            error = item.get("error") if isinstance(item.get("error"), dict) else {}
            code = _safe_identifier(error.get("code"))
            raise AuditionError(f"服务返回错误事件（code={code}）；未保存结果，未自动重试。")
        if final:
            raise AuditionError("终止事件后仍收到额外事件，未保存结果。")
        if kind == "ready":
            if ready:
                raise AuditionError("响应包含重复 ready 事件。")
            ready = True
            events.append({"event": "ready", "session_id": item.get("session_id")})
        elif kind == "audio":
            if not ready or not isinstance(item.get("audio"), str):
                raise AuditionError("音频事件缺失有效 ready 或 Base64 字段。")
            try:
                chunk = base64.b64decode(item["audio"], validate=True)
            except (ValueError, binascii.Error) as exc:
                raise AuditionError("音频片段的 Base64 编码无效，未保存音频。") from exc
            if len(audio) + len(chunk) > MAX_AUDIO_BYTES:
                raise AuditionError("试听音频超过本地大小限制。")
            audio.extend(chunk)
            chunk_index += 1
            events.append({
                "event": "audio", "chunk_index": chunk_index,
                "audio_bytes": len(chunk), "audio_sha256": hashlib.sha256(chunk).hexdigest(),
            })
        elif kind == "alignment":
            if not ready:
                raise AuditionError("字幕事件出现在 ready 之前。")
            events.append({k: item[k] for k in ("event", "text", "words", "phonemes") if k in item})
        elif kind == "final":
            if not ready or item.get("is_final") is not True or item.get("reason") != FINAL_REASON:
                raise AuditionError("未收到符合协议的 CLOSED 终止事件。")
            final = True
            events.append({"event": "final", "is_final": True, "reason": FINAL_REASON})
        else:
            raise AuditionError("收到未知响应事件；请核对供应商最新接口版本。")
    if not final:
        raise AuditionError("响应在有效 final 事件前结束，未保存不完整音频。")
    if not audio:
        raise AuditionError("响应已结束但未收到音频，未保存空文件。")
    return bytes(audio), events


def generate_once(url: str, body: dict, key: str, request_id: str, timeout: float):
    payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(url, data=payload, method="POST", headers={
        "X-Api-Key": key, "X-Request-Id": request_id,
        "Content-Type": "application/json", "Accept": "text/plain",
    })
    # Redirects are rejected; errors never print response bodies or request headers.
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(request, timeout=timeout) as response:
            if response.status != 200:
                raise AuditionError(f"接口返回 HTTP {response.status}，未自动重试。")
            return parse_stream(limited_lines(response))
    except urllib.error.HTTPError as exc:
        raise AuditionError(
            f"接口返回 HTTP {exc.code}。请核对账号开通状态、音色权限及余额；未自动重试。"
        ) from None
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise AuditionError(
            "网络请求失败或超时，计费结果可能不确定；未自动重试，请先在供应商控制台核对请求记录。"
        ) from None


def save_bundle(audio: bytes, events: list[dict], body: dict, voice: dict,
                request_id: str, output_dir: Path) -> Path:
    """Expose both completed files together using a same-filesystem directory rename."""
    output_dir.mkdir(parents=True, exist_ok=True)
    now = dt.datetime.now(dt.timezone.utc)
    bundle_name = f"audition_{voice['key']}_{now:%Y%m%dT%H%M%SZ}_{request_id[:8]}"
    destination = output_dir / bundle_name
    if destination.exists():
        raise AuditionError("目标试听目录已存在；为避免覆盖，已停止保存。")
    stage = Path(tempfile.mkdtemp(prefix=".audition_staging_", dir=output_dir))
    try:
        metadata = {
            "schema_version": "1.0", "created_at": now.isoformat(),
            "request_id": request_id, "voice_key": voice["key"], "voice_id": voice["voice_id"],
            "selection_status": "candidate", "commercial_license_status": voice.get("license_status", "pending"),
            "request_body": body, "audio_file": "audition.mp3", "audio_bytes": len(audio),
            "audio_sha256": hashlib.sha256(audio).hexdigest(),
            "stream_complete": True, "audio_quality_verified": False,
            "events": events,
        }
        json_bytes = (json.dumps(metadata, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        for name, data in (("audition.mp3", audio), ("events.json", json_bytes)):
            with (stage / name).open("xb") as handle:
                handle.write(data)
                handle.flush()
                os.fsync(handle.fileno())
        os.rename(stage, destination)
    except Exception:
        shutil.rmtree(stage, ignore_errors=True)
        raise
    return destination


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--list", action="store_true", help="列出候选及官方样音入口；不联网")
    mode.add_argument("--dry-run", action="store_true", help="打印请求体；不读取 API Key、不联网")
    mode.add_argument("--generate", action="store_true", help="显式请求一次试听合成，可能按账号计费")
    parser.add_argument("--voice", help="候选 key、完整中文名称或白名单 voice_id")
    parser.add_argument("--text-file", type=Path, help="可选 UTF-8 纯文本；最多600字符，不接受未填模板")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "auditions", help="成功试听输出目录")
    parser.add_argument("--timeout", type=float, default=60.0, help="单次网络操作超时秒数，范围1–60")
    args = parser.parse_args(argv)
    try:
        candidates = load_candidates()
        if args.list or not (args.dry_run or args.generate):
            print("候选音色（未听评，商用许可待按账号合同确认；未生成定制试听）：")
            for voice in candidates:
                print(f"  {voice['key']}: {voice['name']}\n    {voice['voice_id']}")
            print("官方公开样音入口：")
            print("https://docs.volcengine.com/docs/doubao-voice/voice-list-3-0-1?lang=zh")
            print("自定义试听需显式使用 --generate --voice KEY；默认不联网。")
            return 0
        if not args.voice:
            raise AuditionError("--dry-run 和 --generate 均须显式指定 --voice。")
        if not 1 <= args.timeout <= 60:
            raise AuditionError("--timeout 必须在 1–60 秒之间。")
        voice = choose_voice(candidates, args.voice)
        text = DEFAULT_TEXT
        if args.text_file:
            if args.text_file.stat().st_size > MAX_TEXT_CHARS * 4 + 3:
                raise AuditionError("文本文件过大；试听仅接受最多600字符的短文。")
            text = args.text_file.read_text(encoding="utf-8-sig")
        url, body = build_request(voice, text)
        if args.dry_run:
            print(json.dumps({"mode": "dry-run", "network_request_sent": False,
                              "method": "POST", "url": url, "body": body}, ensure_ascii=False, indent=2))
            return 0
        key = os.environ.get(API_KEY_ENV, "").strip()
        if not key:
            raise AuditionError(
                f"未配置 {API_KEY_ENV}。未发送请求；请先在已开通服务的账号中取得密钥并在本机安全设置环境变量。"
            )
        if "\r" in key or "\n" in key:
            raise AuditionError("API Key 格式无效；未发送请求。")
        request_id = str(uuid.uuid4())
        print(f"开始一次候选试听请求，request_id={request_id}；不会自动重试。")
        audio, events = generate_once(url, body, key, request_id, args.timeout)
        destination = save_bundle(audio, events, body, voice, request_id, args.output_dir.resolve())
        print(f"已保存完整试听：{destination / 'audition.mp3'}")
        print(f"事件记录：{destination / 'events.json'}")
        print("此结果仍为候选试听；音色商用许可、实际读音与声音质量尚未由本工具确认。")
        return 0
    except AuditionError as exc:
        print(f"未完成：{exc}", file=sys.stderr)
        return 2
    except (OSError, UnicodeError):
        print("未完成：本地文件无法读取或保存。若请求已发出，请先核对供应商记录，不要盲目重发。", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
