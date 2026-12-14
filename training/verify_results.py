"""Check the saved local experiment without installing PyTorch or downloading weights."""
import argparse
import hashlib
import itertools
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent


def checksum(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def read(file):
    return json.loads(file.read_text(encoding="utf-8"))


def records(file):
    rows = [json.loads(x) for x in file.read_text(encoding="utf-8").splitlines()]
    unique = {s["id"]: s for s in rows}
    require(len(unique) == len(rows), "repeated scene")
    return unique


def require(condition, message):
    if not condition:
        raise ValueError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", type=Path, help="Also verify an adapter file and the reload evaluation")
    args = parser.parse_args()
    report = read(HERE / "line-editor-report.json")
    pilot = read(HERE / "controlled-report.json")
    source = HERE / "scenes.jsonl"
    scenarios = records(source)
    controlled = records(HERE / "controlled.jsonl")
    require(checksum(source) == report["data_sha256"], "corpus changed")
    require(checksum(HERE / "line_editor.py") == report["training_script_sha256"], "training script changed")
    require(checksum(HERE / "controlled.jsonl") == pilot["source_sha256"], "pilot changed")
    require(pilot["adapter_sha256"] == report["adapter_sha256"], "mismatched weights")
    train, test = set(report["train_ids"]), set(report["test_ids"])
    require(train.isdisjoint(test) and train | test == set(scenarios), "inconsistent split")
    require(set(scenarios).isdisjoint(controlled), "pilot reused case")
    for subset in ("train", "test"):
        ids = set(report[subset + "_ids"])
        require(ids == {k for k, v in scenarios.items() if v["split"] == subset}, "wrong labels")
    require(report["examples_per_epoch"] == sum(len(scenarios[k]["lines"]) + 1 for k in train), "example count")
    steps = math.ceil(report["examples_per_epoch"] / report["effective_batch_size"]) * report["epochs"]
    require(report["optimizer_steps"] == steps and len(report["train_nll"]) == report["epochs"], "steps")
    for mode in ("baseline", "adapted"):
        result = report[mode]
        require(result["next_line_count"] == sum(len(scenarios[k]["lines"]) for k in test), "next lines")
        require(result["revision_count"] == len(test) == len(result["details"]), "revision count")
        require({item["id"] for item in result["details"]} == test, "missing evaluation")
        for item in result["details"]:
            scene = scenarios[item["id"]]
            target = scene["lines"][scene["bad"]["line"] - 1]["text"]
            require(item["reference"] == target and item["bad"] == scene["bad"]["text"], "label mismatch")
            require(target not in item["prompt"], "target leaked into prompt")
        preferred = sum(x["gold_nll"] < x["bad_nll"] for x in result["details"])
        require(preferred == result["preferred_gold"], "preference mismatch")
        require(len(pilot[mode]) == len(controlled) and {p["id"] for p in pilot[mode]} == set(controlled), "pilot split")
        for row in pilot[mode]:
            case = controlled[row["id"]]
            keywords = case["anchors"]
            matched = all(x in row["free"] for x in keywords)
            require(matched == row["free_contains_anchors"], "free output mismatch")
            choices = ["".join(group) for group in itertools.product(*case["parts"])]
            choices = [text for text in choices if all(x in text for x in keywords)]
            require(len(choices) == row["choices"] and row["selected_from_fragments"] in choices, "selection")
        print(mode, "preferred", preferred, "of", len(test), "free with both terms",
              sum(row["free_contains_anchors"] for row in pilot[mode]), "of", len(controlled))
    if args.local:
        require(checksum(args.local / "adapter.safetensors") == report["adapter_sha256"], "wrong adapter")
        require(report["adapted"] == read(args.local / "reload-eval.json"), "reload result mismatch")
        print("Local adapter and reloaded evaluation match")


if __name__ == "__main__":
    main()
