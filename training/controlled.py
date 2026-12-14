"""Separate six-case pilot. Compare free writing with author-constrained phrase choices."""
import argparse
import itertools
import json
from pathlib import Path

import torch
from safetensors.torch import load_file

from line_editor import HERE, LAB, adapters, digest, encode, generate, load, nll, write


def plan(row):
    return (
        row["industry"] + "。\n" + row["context"] + "\n轮到" + row["speaker"] + "，"
        + row["action"] + "。这句必须提到" + "、".join(row["anchors"]) + "。"
    )


@torch.inference_mode()
def run(tokenizer, model, cases):
    all_results = []
    for row in cases:
        prompt = encode(tokenizer, plan(row))

        def allowed(text):
            return all(anchor in text for anchor in row["anchors"])

        def score(text):
            response = tokenizer.encode(text, add_special_tokens=False) + [tokenizer.eos_token_id]
            return nll(model, prompt, response).item()

        # The writer authors the fragments. The model only scores their combinations.
        count = 1
        for group in row["parts"]:
            count *= len(group)
        if count > 512:
            raise ValueError("too many candidate combinations")
        candidates = ["".join(parts) for parts in itertools.product(*row["parts"])]
        approved = [text for text in candidates if allowed(text)]
        if not approved:
            raise ValueError(row["id"] + " missing anchors")
        direct = generate(tokenizer, model, prompt)
        all_results.append(dict(
            id=row["id"], free=direct, free_contains_anchors=allowed(direct),
            choices=len(approved), selected_from_fragments=min(approved, key=score),
        ))
    return all_results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, default=LAB / "qwen")
    parser.add_argument("--out", type=Path, default=LAB / "line-editor")
    parser.add_argument("--device", choices=("cpu", "cuda"), default="cuda")
    args = parser.parse_args()
    source = HERE / "controlled.jsonl"
    cases = [json.loads(line) for line in source.read_text(encoding="utf-8").splitlines()]
    report = json.loads((args.out / "report.json").read_text(encoding="utf-8"))
    blocked = set(report["train_ids"] + report["test_ids"])
    if blocked.intersection(row["id"] for row in cases):
        raise ValueError("reused id")
    model_file = args.out / "adapter.safetensors"
    if digest(model_file) != report["adapter_sha256"]:
        raise ValueError("adapter checksum mismatch")
    tokenizer, model = load(args.base, args.device)
    pilot = dict(
        source_sha256=digest(source), adapter_sha256=report["adapter_sha256"],
        baseline=run(tokenizer, model, cases),
    )
    weights = load_file(model_file)
    params = adapters(model)
    if params.keys() != weights.keys():
        raise ValueError("wrong adapter")
    with torch.no_grad():
        for key, param in params.items():
            param.copy_(weights[key])
    pilot["adapted"] = run(tokenizer, model, cases)
    write(args.out / "controlled-report.json", pilot)


if __name__ == "__main__":
    main()
