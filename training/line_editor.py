"""Local-only LoRA experiment for one spoken turn in a business drama."""
import argparse
import hashlib
import json
import math
import os
import random
import time
from pathlib import Path
from statistics import mean

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ["TOKENIZERS_PARALLELISM"] = "false"

import torch
import torch.nn.functional as F
import transformers
from safetensors.torch import load_file, save_file
from torch import nn
from transformers import AutoModelForCausalLM, AutoTokenizer

HERE = Path(__file__).resolve().parent
CASES = HERE / "scenes.jsonl"
LAB = HERE.parents[1] / "training-lab"
SEED, EPOCHS, BATCH, LR = 631, 3, 4, 0.00024
FIRST_LAYER, RANK, ALPHA = 8, 8, 16
PROJECTIONS = ("q_proj", "k_proj", "v_proj", "o_proj")
SPEAKER = {"owner": "老板", "xiaodu": "小都"}
SYSTEM = "你为经营短剧写对白。小都是受老板委托的子都财税顾问。按人物动作接住上句，只输出角色当下说的一句口语，不写角色名、解释或动作。别编新事实。"
HASHES = {
    "config.json": "18e18afcaccafade98daf13a54092927904649e1dd4eba8299ab717d5d94ff45",
    "generation_config.json": "e558847a8b4402616f1273797b015104dc266fe4b520056fca88823ba8f8ebe6",
    "model.safetensors": "fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe",
    "tokenizer.json": "c0382117ea329cdf097041132f6d735924b697924d6f6fc3945713e96ce87539",
    "tokenizer_config.json": "5b5d4f65d0acd3b2d56a35b56d374a36cbc1c8fa5cf3b3febbbfabf22f359583",
}


def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def cases():
    rows = [json.loads(line) for line in CASES.read_text(encoding="utf-8").splitlines()]
    seen_lines = set()
    for key in ("id", "industry", "commission"):
        if len({scene[key] for scene in rows}) != len(rows):
            raise ValueError(f"duplicate {key}")
    for scene in rows:
        if scene["split"] not in ("train", "test") or len(scene["facts"]) < 2:
            raise ValueError(scene["id"])
        lines = scene["lines"]
        bad = scene["bad"]
        if not (1 <= bad["line"] <= len(lines) and bad["reason"].strip() and bad["text"].strip()):
            raise ValueError(f"invalid counterexample in {scene['id']}")
        for line in lines:
            if line["speaker"] not in SPEAKER or not line["action"].strip() or not line["text"].strip():
                raise ValueError(f"bad line in {scene['id']}")
        for text in [x["text"] for x in lines] + [bad["text"]]:
            if text in seen_lines:
                raise ValueError(f"duplicate line in {scene['id']}")
            seen_lines.add(text)
    return {split: [s for s in rows if s["split"] == split] for split in ("train", "test")}


def render(scene, i, revise=False):
    line = scene["lines"][i]
    context = "\n".join(SPEAKER[x["speaker"]] + "：" + x["text"] for x in scene["lines"][:i])
    fields = [
        scene["industry"] + "，" + scene["commission"],
        "已知情况：" + "。".join(scene["facts"]),
        context or "开场",
        "轮到" + SPEAKER[line["speaker"]] + "，" + line["action"] + "。",
    ]
    if revise:
        fields += ["改掉这句不合适的台词：" + scene["bad"]["text"]]
    return "\n".join(fields)


def encode(tokenizer, content):
    prompt = tokenizer.apply_chat_template(
        [{"role": "system", "content": SYSTEM}, {"role": "user", "content": content}],
        add_generation_prompt=True, tokenize=True,
    )
    if len(prompt) > 768:
        raise ValueError("prompt too long for local experiment")
    return prompt


def examples(tokenizer, rows):
    for s in rows:
        for i, line in enumerate(s["lines"]):
            for revise in ([False, True] if s["bad"]["line"] == i + 1 else [False]):
                prompt = encode(tokenizer, render(s, i, revise))
                reply = tokenizer.encode(line["text"], add_special_tokens=False) + [tokenizer.eos_token_id]
                yield prompt, reply, revise


class LoRA(nn.Module):
    """Float32 adapters with a frozen, half-precision projection on CUDA."""

    def __init__(self, frozen):
        super().__init__()
        self.frozen = frozen
        device = frozen.weight.device
        self.down = nn.Linear(frozen.in_features, RANK, bias=False, device=device)
        self.up = nn.Linear(RANK, frozen.out_features, bias=False, device=device)
        nn.init.zeros_(self.up.weight)

    def forward(self, x):
        delta = self.up(self.down(x.float())) * (ALPHA / RANK)
        return self.frozen(x) + delta.to(x.dtype)


def load(base, device):
    for file, sha in HASHES.items():
        if digest(base / file) != sha:
            raise ValueError("unexpected Qwen2.5-0.5B-Instruct file " + file)
    tokenizer = AutoTokenizer.from_pretrained(base, local_files_only=True, trust_remote_code=False)
    model = AutoModelForCausalLM.from_pretrained(
        base, dtype=torch.float16 if device == "cuda" else torch.float32,
        local_files_only=True, trust_remote_code=False, use_safetensors=True,
    ).to(device)
    model.requires_grad_(False)
    for layer in model.model.layers[FIRST_LAYER:]:
        for name in PROJECTIONS:
            setattr(layer.self_attn, name, LoRA(getattr(layer.self_attn, name)))
    model.eval()
    return tokenizer, model


def adapters(model):
    return {key: v for key, v in model.named_parameters() if v.requires_grad}


def nll(model, prompt, reply):
    # Ignore prompt losses. Only form vocabulary logits for the continuation.
    tokens = torch.tensor([prompt + reply], device=model.device)
    states = model.model(input_ids=tokens[:, :-1], use_cache=False).last_hidden_state
    logits = model.lm_head(states[0, -len(reply):]).float()
    return F.cross_entropy(logits, tokens[0, -len(reply):])


@torch.inference_mode()
def generate(tokenizer, model, prompt):
    ids = torch.tensor([prompt], device=model.device)
    output = model.generate(
        input_ids=ids, attention_mask=torch.ones_like(ids),
        generation_config=transformers.GenerationConfig(
            max_new_tokens=72, do_sample=False, no_repeat_ngram_size=4,
            eos_token_id=tokenizer.eos_token_id, pad_token_id=tokenizer.pad_token_id,
        ),
    )
    return tokenizer.decode(output[0, len(prompt):], skip_special_tokens=True).strip()


@torch.inference_mode()
def evaluate(tokenizer, model, rows):
    model.eval()
    losses = {False: [], True: []}
    details = []
    for s in rows:
        idx = s["bad"]["line"] - 1
        plain = encode(tokenizer, render(s, idx))
        draft = encode(tokenizer, render(s, idx, True))
        good = s["lines"][idx]["text"]
        bad = s["bad"]["text"]
        def score(text):
            ids = tokenizer.encode(text, add_special_tokens=False) + [tokenizer.eos_token_id]
            return nll(model, plain, ids).item()
        details.append(dict(
            id=s["id"], reference=good, bad=bad, prompt=render(s, idx, True),
            gold_nll=score(good), bad_nll=score(bad),
            generated=generate(tokenizer, model, draft),
        ))
        for prompt, reply, revise in examples(tokenizer, [s]):
            losses[revise].append(nll(model, prompt, reply).item())
        print("tested", s["id"], flush=True)
    return dict(
        next_line_count=len(losses[False]), next_line_nll=mean(losses[False]),
        revision_count=len(losses[True]), revision_nll=mean(losses[True]),
        preferred_gold=sum(item["gold_nll"] < item["bad_nll"] for item in details),
        details=details,
    )


def train(model, samples):
    params = list(adapters(model).values())
    optimizer = torch.optim.AdamW(params, lr=LR, weight_decay=0.01)
    epochs = []
    model.train()
    for epoch in range(EPOCHS):
        random.shuffle(samples)
        losses = []
        for start in range(0, len(samples), BATCH):
            batch = samples[start:start + BATCH]
            optimizer.zero_grad(set_to_none=True)
            for prompt, reply, _ in batch:
                loss = nll(model, prompt, reply)
                losses.append(loss.item())
                (loss / len(batch)).backward()
            nn.utils.clip_grad_norm_(params, 1.0, error_if_nonfinite=True)
            optimizer.step()
        epochs.append(mean(losses))
        print("epoch", epoch + 1, epochs[-1], flush=True)
    model.eval()
    return epochs


def write(file, data):
    file.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("check", "train", "eval", "demo"))
    parser.add_argument("--base", type=Path, default=LAB / "qwen")
    parser.add_argument("--out", type=Path, default=LAB / "line-editor")
    parser.add_argument("--device", choices=("cpu", "cuda"), default="cuda")
    parser.add_argument("--case", default="cloth")
    parser.add_argument("--input", type=Path, help="Local JSON scene for demo, last line is the turn to rewrite")
    args = parser.parse_args()
    rows = cases()
    print("cases", {k: len(v) for k, v in rows.items()}, flush=True)
    if args.mode == "check":
        return
    random.seed(SEED)
    torch.manual_seed(SEED)
    started = time.perf_counter()
    out = args.out
    file = out / "adapter.safetensors"
    if args.mode == "train":
        out.mkdir(parents=True, exist_ok=False)
    tokenizer, model = load(args.base, args.device)
    if args.mode == "train":
        samples = list(examples(tokenizer, rows["train"]))
        report = dict(
            model="Qwen/Qwen2.5-0.5B-Instruct", base_sha256=HASHES["model.safetensors"],
            data_sha256=digest(CASES), training_script_sha256=digest(Path(__file__)),
            device=torch.cuda.get_device_name() if args.device == "cuda" else "cpu",
            torch=torch.__version__, transformers=transformers.__version__,
            train_ids=[s["id"] for s in rows["train"]], test_ids=[s["id"] for s in rows["test"]],
            seed=SEED, epochs=EPOCHS, effective_batch_size=BATCH, examples_per_epoch=len(samples),
            optimizer_steps=math.ceil(len(samples) / BATCH) * EPOCHS, lr=LR,
            lora=dict(first_layer=FIRST_LAYER, rank=RANK, alpha=ALPHA, projections=PROJECTIONS),
            trainable_parameters=sum(v.numel() for v in adapters(model).values()),
        )
        print("start", report["trainable_parameters"], "trainable parameters", flush=True)
        report["baseline"] = evaluate(tokenizer, model, rows["test"])
        write(out / "baseline.json", report)
        report["train_nll"] = train(model, samples)
        save_file({k: v.detach().cpu().contiguous() for k, v in adapters(model).items()}, file)
        report["adapter_sha256"] = digest(file)
        report["adapted"] = evaluate(tokenizer, model, rows["test"])
        report["elapsed_seconds"] = time.perf_counter() - started
        if args.device == "cuda":
            report["peak_cuda_mib"] = torch.cuda.max_memory_allocated() // 2**20
        write(out / "report.json", report)
        return
    report = json.loads((out / "report.json").read_text(encoding="utf-8"))
    if digest(file) != report["adapter_sha256"]:
        raise ValueError("adapter checksum mismatch")
    tensors = load_file(file)
    params = adapters(model)
    if params.keys() != tensors.keys():
        raise ValueError("incompatible LoRA keys")
    with torch.no_grad():
        for name, p in params.items():
            p.copy_(tensors[name])
    if args.mode == "eval":
        if digest(CASES) != report["data_sha256"]:
            raise ValueError("data changed")
        results = evaluate(tokenizer, model, rows["test"])
        print("same as in-memory evaluation", results == report["adapted"])
        write(out / "reload-eval.json", results)
        return
    scene = (json.loads(args.input.read_text(encoding="utf-8-sig")) if args.input else
             next(s for s in rows["test"] if s["id"] == args.case))
    prompt = encode(tokenizer, render(scene, scene["bad"]["line"] - 1, True))
    print(generate(tokenizer, model, prompt))


if __name__ == "__main__":
    main()
