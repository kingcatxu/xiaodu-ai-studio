#!/usr/bin/env python3
"""Offline, fail-closed release gate. No network, publishing, or ledger writes.

This validates a documented subset of the accompanying JSON Schema plus release
invariants. It does NOT assess the truth of source text or supplied QA reports.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

PACKAGE_ROOT = Path(__file__).resolve().parents[1]
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
EP_RE = re.compile(r"^EP[0-9]{3,}$")
VERSION_RE = re.compile(r"^[0-9]+\.[0-9]+\.[0-9]+$")
PLATFORMS = {"douyin", "xiaohongshu", "wechat_channels"}
MAX_SOURCE_AGE_DAYS = 7  # Editorial freshness policy, not a legal expiry period.
MAX_QA_AGE_DAYS = 7
REQUIRED_QA = {
    "source_validity": "content",
    "claim_support": "content",
    "applicability": "content",
    "script_text": "content",
    "pronunciation": "audio",
    "voice_identity": "audio",
    "character_identity": "video",
    "logo_consistency": "video",
    "lip_sync": "video",
    "subtitle_alignment": "video",
    "numeric_consistency": "video",
    "technical_media": "video",
    "aigc_label": "video",
    "platform_requirements": "release",
}
REQUIRED_PUBLISH_CHECKS = (
    "account_authorization", "api_permission", "platform_policy",
    "operation_awareness", "confirmation_capability", "ai_declaration",
)
REQUIRED_LOGO_CHECKS = (
    "visible_when_uniform_visible", "wearer_left_chest", "geometry_matches_source",
    "color_matches_source", "not_mirrored", "unobscured",
)


def canonical_hash(value):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True,
                     separators=(",", ":"), allow_nan=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def idempotency_key(episode_id, version, platform):
    return f"{episode_id}|{version}|{platform}"


def release_hash(episode):
    p = episode.get("publish", {})
    a = episode.get("artifacts", {})
    return canonical_hash({
        "episode_id": episode.get("episode_id"),
        "version": episode.get("version"),
        "content_sha256": canonical_hash(episode.get("content")),
        "video_sha256": a.get("video", {}).get("sha256"),
        "audio_sha256": a.get("audio", {}).get("sha256"),
        "subtitle_sha256": a.get("subtitle", {}).get("sha256"),
        "platform": p.get("platform"), "account_id": p.get("account_id"),
        "options": p.get("options"),
    })


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def strict_json(path):
    def pairs(items):
        out = {}
        for key, value in items:
            if key in out:
                raise ValueError(f"duplicate JSON key: {key}")
            out[key] = value
        return out

    def invalid_constant(value):
        raise ValueError(f"non-JSON numeric value: {value}")

    with Path(path).open(encoding="utf-8") as stream:
        return json.load(stream, object_pairs_hook=pairs,
                         parse_constant=invalid_constant)


class Gate:
    def __init__(self, as_of, root):
        self.as_of = as_of
        self.root = Path(root).resolve()
        self.errors = []

    def reject(self, code, field, message):
        self.errors.append({"code": code, "field": field, "message": message})

    def mapping(self, value, field):
        if not isinstance(value, dict):
            self.reject("OBJECT_REQUIRED", field, "Expected a JSON object.")
            return {}
        return value

    def text(self, value, field):
        if not nonempty(value):
            self.reject("VALUE_MISSING", field, "A non-empty value is required.")

    def checked_date(self, value, field):
        try:
            if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
                raise ValueError()
            return date.fromisoformat(value)
        except (ValueError, TypeError):
            self.reject("DATE_INVALID", field, "Use a real ISO date, YYYY-MM-DD.")
            return None

    def freshness(self, record, field, max_age=7):
        checked = self.checked_date(record.get("checked_at"), field + ".checked_at")
        until = self.checked_date(record.get("valid_until"), field + ".valid_until")
        if checked and checked > self.as_of:
            self.reject("EVIDENCE_FROM_FUTURE", field, "Check date is after --as-of.")
        if checked and self.as_of - checked > timedelta(days=max_age):
            self.reject("EVIDENCE_TOO_OLD", field, "Evidence requires a fresh check.")
        if until and self.as_of > until:
            self.reject("EVIDENCE_EXPIRED", field, "Evidence has expired.")
        if checked and until and until < checked:
            self.reject("DATE_ORDER_INVALID", field, "Expiry precedes the check date.")

    def file_ref(self, ref, field):
        ref = self.mapping(ref, field)
        path, digest = ref.get("path"), ref.get("sha256")
        if not nonempty(path) or not isinstance(digest, str) or not SHA_RE.fullmatch(digest):
            self.reject("FILE_EVIDENCE_MISSING", field, "Local file path and SHA-256 are required.")
            return
        try:
            resolved = (self.root / path).resolve()
            if not resolved.is_relative_to(self.root):
                self.reject("FILE_OUTSIDE_ROOT", field, "Evidence must be inside the package/assets root.")
                return
            if not resolved.is_file():
                self.reject("FILE_NOT_FOUND", field, "The referenced evidence file is absent.")
                return
            digestor = hashlib.sha256()
            with resolved.open("rb") as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    digestor.update(chunk)
            if digestor.hexdigest() != digest:
                self.reject("FILE_HASH_MISMATCH", field, "Bytes differ from the recorded SHA-256.")
        except (OSError, ValueError) as exc:
            self.reject("FILE_UNREADABLE", field, str(exc))

    def report(self, report, field, binding, max_age=7):
        report = self.mapping(report, field)
        if report.get("status") != "pass":
            self.reject("CHECK_NOT_PASS", field, f"Only pass is accepted; got {report.get('status')!r}.")
        self.text(report.get("checker_id"), field + ".checker_id")
        self.file_ref(report.get("evidence"), field + ".evidence")
        self.freshness(report, field, max_age)
        if not isinstance(binding, str) or not SHA_RE.fullmatch(binding) or report.get("binding_sha256") != binding:
            self.reject("CHECK_BINDING_MISMATCH", field, "Report must bind to the current content, media, or release hash.")


def validate(episode, character, voice, ledger, as_of, root=PACKAGE_ROOT):
    g = Gate(as_of, root)
    episode = g.mapping(episode, "episode")
    character = g.mapping(character, "character")
    voice = g.mapping(voice, "voice")
    if episode.get("schema_version") != "0.1.0":
        g.reject("SCHEMA_VERSION", "schema_version", "Unsupported schema version.")
    if not isinstance(episode.get("episode_id"), str) or not EP_RE.fullmatch(episode["episode_id"]):
        g.reject("EPISODE_ID", "episode_id", "Expected EP followed by at least three digits.")
    if not isinstance(episode.get("version"), str) or not VERSION_RE.fullmatch(episode["version"]):
        g.reject("EPISODE_VERSION", "version", "Expected a numeric semantic version.")
    if episode.get("state") != "READY_FOR_PUBLISH":
        g.reject("STATE_NOT_READY", "state", "The episode has not reached READY_FOR_PUBLISH.")

    if character.get("character_id") != "XD_MAIN" or episode.get("character_id") != "XD_MAIN":
        g.reject("CHARACTER_ID", "character_id", "The fixed host must be XD_MAIN.")
    if character.get("status") != "approved":
        g.reject("CHARACTER_NOT_APPROVED", "character.status", "The visual identity is not final.")
    if (character.get("style") != "refined_chinese_digital_comic"
            or character.get("visual_direction_status") != "confirmed_by_user"):
        g.reject("VISUAL_DIRECTION_MISMATCH", "character.style", "Use the user-confirmed comic direction.")
    if character.get("generated_asset_status") != "approved":
        g.reject("VISUAL_ASSET_NOT_APPROVED", "character.generated_asset_status", "Generated candidates are not an approved master asset.")
    if episode.get("character_version") != character.get("version"):
        g.reject("CHARACTER_VERSION", "character_version", "Character version differs from the frozen config.")
    g.file_ref(character.get("master_reference"), "character.master_reference")
    g.file_ref(character.get("approval_evidence"), "character.approval_evidence")
    g.file_ref(character.get("brand_logo_reference"), "character.brand_logo_reference")

    if voice.get("status") != "approved":
        g.reject("VOICE_NOT_APPROVED", "voice.status", "The voice has not been auditioned and finalized.")
    for name in ("provider", "model_id", "voice_id", "dictionary_version"):
        g.text(voice.get(name), "voice." + name)
    pronunciation = g.mapping(voice.get("brand_pronunciation"), "voice.brand_pronunciation")
    if (pronunciation.get("status") != "confirmed_by_user"
            or pronunciation.get("text") != "小都"
            or pronunciation.get("pinyin") != "xiao3 du1"):
        g.reject("NAME_PRONUNCIATION_PENDING", "voice.brand_pronunciation", "The user-confirmed brand reading must be xiao3 du1.")
    if voice.get("rights_status") != "verified":
        g.reject("VOICE_RIGHTS_PENDING", "voice.rights_status", "Voice use rights remain unverified.")
    g.file_ref(voice.get("rights_evidence"), "voice.rights_evidence")
    g.file_ref(voice.get("approved_sample"), "voice.approved_sample")
    snapshot = g.mapping(episode.get("voice_snapshot"), "voice_snapshot")
    for name in ("version", "provider", "model_id", "voice_id", "dictionary_version"):
        if not nonempty(voice.get(name)) or snapshot.get(name) != voice.get(name):
            g.reject("VOICE_CONFIG_MISMATCH", "voice_snapshot." + name, "Episode voice must match the approved frozen config.")
    if snapshot.get("brand_pronunciation") != pronunciation:
        g.reject("VOICE_CONFIG_MISMATCH", "voice_snapshot.brand_pronunciation", "Episode pronunciation must match the confirmed config.")

    content = g.mapping(episode.get("content"), "content")
    g.text(content.get("title"), "content.title")
    scope = g.mapping(content.get("scope"), "content.scope")
    for name in ("jurisdiction", "subject", "tax_period", "tax_type", "conditions", "exclusions"):
        g.text(scope.get(name), "content.scope." + name)
    claims = content.get("claims")
    if not isinstance(claims, list) or not claims:
        g.reject("CLAIMS_MISSING", "content.claims", "At least one separately sourced claim is required.")
        claims = []
    segments = content.get("segments")
    if not isinstance(segments, list) or not segments:
        g.reject("SCRIPT_MISSING", "content.segments", "Script segments are required.")
        segments = []
    for i, segment in enumerate(segments):
        segment = g.mapping(segment, f"content.segments[{i}]")
        if segment.get("speaker_id") != "XD_MAIN":
            g.reject("UNCONFIGURED_SPEAKER", f"content.segments[{i}]", "This starter gate only supports the configured host XD_MAIN.")
        for name in ("spoken_text", "subtitle_text", "visual"):
            g.text(segment.get(name), f"content.segments[{i}].{name}")

    sources = episode.get("sources")
    if not isinstance(sources, list) or not sources:
        g.reject("SOURCES_MISSING", "sources", "Source records are required.")
        sources = []
    source_ids = set()
    for i, source in enumerate(sources):
        field = f"sources[{i}]"
        source = g.mapping(source, field)
        source_id = source.get("source_id")
        if not nonempty(source_id) or source_id in source_ids:
            g.reject("SOURCE_ID_INVALID", field, "Source IDs must be non-empty and unique.")
        elif isinstance(source_id, str):
            source_ids.add(source_id)
        for name in ("title", "clauses", "jurisdiction", "subject"):
            g.text(source.get(name), field + "." + name)
        parsed = urlsplit(source.get("url") or "")
        host = parsed.hostname or ""
        if parsed.scheme != "https" or not (host.endswith(".gov.cn") or host == "gov.cn"):
            g.reject("SOURCE_NOT_ALLOWLISTED", field + ".url", "This template requires an HTTPS Chinese government primary source.")
        if source.get("validity_status") != "in_force" or source.get("verification_status") != "verified":
            g.reject("SOURCE_UNVERIFIED", field, "Validity and verification must both be resolved.")
        g.freshness({"checked_at": source.get("verified_at"), "valid_until": source.get("evidence_expires_at")}, field, MAX_SOURCE_AGE_DAYS)
        g.file_ref(source.get("snapshot"), field + ".snapshot")
    claim_ids = set()
    for i, claim in enumerate(claims):
        field = f"content.claims[{i}]"
        claim = g.mapping(claim, field)
        cid = claim.get("claim_id")
        if not nonempty(cid) or cid in claim_ids:
            g.reject("CLAIM_ID_INVALID", field, "Claim IDs must be non-empty and unique.")
        else:
            claim_ids.add(cid)
        g.text(claim.get("text"), field + ".text")
        g.text(claim.get("applicability"), field + ".applicability")
        refs = claim.get("source_ids")
        if not isinstance(refs, list) or not refs or any(not isinstance(x, str) or x not in source_ids for x in refs):
            g.reject("CLAIM_EVIDENCE_MISSING", field, "Every claim must reference existing source IDs.")

    artifacts = g.mapping(episode.get("artifacts"), "artifacts")
    chash = canonical_hash(content)
    if artifacts.get("content_sha256") != chash:
        g.reject("CONTENT_HASH_MISMATCH", "artifacts.content_sha256", "The content has changed since its hash was recorded.")
    targets = {"content": chash}
    for name in ("video", "audio", "subtitle"):
        ref = g.mapping(artifacts.get(name), "artifacts." + name)
        g.file_ref(ref, "artifacts." + name)
        targets[name] = ref.get("sha256")
    try:
        targets["release"] = release_hash(episode)
    except (TypeError, AttributeError, ValueError):
        targets["release"] = None
        g.reject("RELEASE_STRUCTURE_INVALID", "publish", "Release hash could not be calculated.")

    qa = g.mapping(episode.get("qa"), "qa")
    for unknown in sorted(set(qa) - set(REQUIRED_QA)):
        g.reject("UNKNOWN_QA", "qa." + unknown, "Unknown QA checks cannot silently replace required checks.")
    for name, target in REQUIRED_QA.items():
        g.report(qa.get(name), "qa." + name, targets.get(target), MAX_QA_AGE_DAYS)
    logo_report = g.mapping(qa.get("logo_consistency"), "qa.logo_consistency")
    logo_checks = g.mapping(logo_report.get("checks"), "qa.logo_consistency.checks")
    for name in REQUIRED_LOGO_CHECKS:
        if logo_checks.get(name) != "pass":
            g.reject("LOGO_CHECK_NOT_PASS", "qa.logo_consistency.checks." + name,
                     "Missing, mirrored, changed, misplaced, obscured, or unverified logo must not pass.")
    logo_reference = g.mapping(character.get("brand_logo_reference"), "character.brand_logo_reference")
    if (not isinstance(logo_reference.get("sha256"), str)
            or logo_report.get("reference_sha256") != logo_reference.get("sha256")):
        g.reject("LOGO_REFERENCE_MISMATCH", "qa.logo_consistency.reference_sha256",
                 "Logo QA must reference the current supplied company logo.")

    ai = g.mapping(episode.get("ai_label"), "ai_label")
    if ai.get("visible_status") != "verified" or ai.get("metadata_status") != "verified":
        g.reject("AI_LABEL_UNVERIFIED", "ai_label", "Visible label and applicable metadata handling must be verified.")
    g.text(ai.get("visible_text"), "ai_label.visible_text")

    publish = g.mapping(episode.get("publish"), "publish")
    if publish.get("enabled") is not True:
        g.reject("PUBLISH_DISABLED", "publish.enabled", "Publishing is disabled in the episode.")
    platform = publish.get("platform")
    if platform not in PLATFORMS:
        g.reject("PLATFORM_PENDING", "publish.platform", "A supported target platform must be configured.")
    g.text(publish.get("account_id"), "publish.account_id")
    options = g.mapping(publish.get("options"), "publish.options")
    for name in ("title", "caption", "visibility"):
        g.text(options.get(name), "publish.options." + name)
    readiness = g.mapping(publish.get("readiness"), "publish.readiness")
    for name in REQUIRED_PUBLISH_CHECKS:
        g.report(readiness.get(name), "publish.readiness." + name, targets.get("release"), 1)
    expected_key = idempotency_key(episode.get("episode_id"), episode.get("version"), platform)
    if publish.get("idempotency_key") != expected_key:
        g.reject("IDEMPOTENCY_KEY_INVALID", "publish.idempotency_key", "Key must exactly match episode|version|platform.")
    if ledger is None:
        g.reject("LEDGER_REQUIRED", "ledger", "Supply a readable --ledger before a release gate can pass.")
    else:
        ledger = g.mapping(ledger, "ledger")
        records = ledger.get("records")
        if ledger.get("schema_version") != "0.1.0" or not isinstance(records, list):
            g.reject("LEDGER_INVALID", "ledger", "Expected version 0.1.0 with a records array.")
            records = []
        for i, record in enumerate(records):
            record = g.mapping(record, f"ledger.records[{i}]")
            for name in ("episode_id", "version", "platform", "idempotency_key", "status"):
                g.text(record.get(name), f"ledger.records[{i}].{name}")
            record_key = idempotency_key(record.get("episode_id"), record.get("version"), record.get("platform"))
            if record.get("idempotency_key") != record_key:
                g.reject("LEDGER_KEY_INVALID", f"ledger.records[{i}]", "Ledger record key is internally inconsistent.")
            if record.get("idempotency_key") == expected_key or record_key == expected_key:
                g.reject("DUPLICATE_RELEASE", "publish.idempotency_key", "This episode/version/platform already has a ledger record, regardless of status.")

    return {
        "allowed": not g.errors,
        "validation_scope": "offline_structured_release_gate_only",
        "as_of": as_of.isoformat(),
        "episode_id": episode.get("episode_id"),
        "idempotency_key": expected_key,
        "release_sha256": targets.get("release"),
        "errors": g.errors,
        "publishing_performed": False,
        "ledger_modified": False,
        "limitations": [
            "Does not determine semantic, legal, audio, or visual correctness.",
            "Evidence files and pass labels must come from real upstream checks; their existence is not proof of accuracy.",
            "Implements a release-focused schema subset, not a general JSON Schema validator.",
            "A production publisher still needs transactional key reservation and delivery reconciliation.",
        ],
    }


class JsonArgumentParser(argparse.ArgumentParser):
    def error(self, message):
        raise ValueError(message)


def main(argv=None):
    try:
        parser = JsonArgumentParser(description=__doc__)
        parser.add_argument("episode", type=Path)
        parser.add_argument("--as-of", help="ISO date; defaults to the date in Asia/Shanghai")
        parser.add_argument("--ledger", type=Path)
        parser.add_argument("--config-dir", type=Path, default=PACKAGE_ROOT / "config")
        parser.add_argument("--assets-root", type=Path, default=PACKAGE_ROOT)
        args = parser.parse_args(argv)
        as_of = date.fromisoformat(args.as_of) if args.as_of else datetime.now(ZoneInfo("Asia/Shanghai")).date()
        result = validate(
            strict_json(args.episode),
            strict_json(args.config_dir / "character.json"),
            strict_json(args.config_dir / "voice.json"),
            strict_json(args.ledger) if args.ledger else None,
            as_of, args.assets_root,
        )
    except Exception as exc:
        result = {
            "allowed": False,
            "validation_scope": "offline_structured_release_gate_only",
            "errors": [{"code": "INPUT_OR_VALIDATION_ERROR", "field": "input", "message": str(exc)}],
            "publishing_performed": False,
            "ledger_modified": False,
        }
    print(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False))
    return 0 if result["allowed"] else 2


if __name__ == "__main__":
    sys.exit(main())
