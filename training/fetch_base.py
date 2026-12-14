"""Fetch public Qwen safetensors and tokenizer. No training data or credentials sent."""
import argparse
import shutil
from pathlib import Path
from urllib.request import urlopen

from line_editor import HASHES, LAB, digest

BASE = "https://modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct/resolve/master/"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dest", type=Path, default=LAB / "qwen")
    dest = parser.parse_args().dest
    dest.mkdir(exist_ok=True, parents=True)
    for name, sha in {**HASHES, "LICENSE": "832dd9e00a68dd83b3c3fb9f5588dad7dcf337a0db50f7d9483f310cd292e92e"}.items():
        final = dest / name
        if not final.exists():
            tmp = dest / (name + ".part")
            with urlopen(BASE + name, timeout=90) as remote, tmp.open("wb") as local:
                shutil.copyfileobj(remote, local, 1024 * 1024)
            if digest(tmp) != sha:
                raise ValueError(f"unexpected public weights or tokenizer {name}")
            tmp.rename(final)
        if digest(final) != sha:
            raise ValueError(f"existing local file differs {name}")
        print("verified", name)


if __name__ == "__main__":
    main()
