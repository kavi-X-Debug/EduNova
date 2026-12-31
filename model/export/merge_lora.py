"""Writes the trained LoRA adapter into a copy of the base model.

    python model/export/merge_lora.py --base model/cache/base/gemma-4-E4B-it --adapter model/out/run/best --out model/out/merged

The usual way loads the whole model (16 GB) into memory. This laptop has 16 GB in all, so the file is copied and only the
trained layers are changed, one at a time, in place. The arithmetic is done by PyTorch; the tests use plain Python.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import struct
import sys
from pathlib import Path


def read_header(path: Path) -> tuple[dict, int]:
    """The table of contents of a safetensors file, and where the data starts."""
    with path.open("rb") as f:
        size = struct.unpack("<Q", f.read(8))[0]
        head = json.loads(f.read(size))
    head.pop("__metadata__", None)
    return head, 8 + size


def base_name(adapter_key: str) -> tuple[str, str]:
    """'base_model.model.model.layers.3.mlp.up_proj.lora_A.weight' -> ('layers.3.mlp.up_proj', 'A')"""
    m = re.fullmatch(r".*?\b(layers\.\d+\.[\w.]+?)\.lora_([AB])(?:\.default)?\.weight", adapter_key)
    if not m:
        raise SystemExit(f"This adapter holds something that cannot be merged: {adapter_key}")
    return m[1], m[2]


def plan(base: dict, adapter: dict) -> list[tuple[str, str, str]]:
    """(tensor in the base file, A, B) for each trained layer. Stops when one does not fit, so nothing is half merged."""
    pairs: dict[str, dict] = {}
    for key in adapter:
        layer, side = base_name(key)
        pairs.setdefault(layer, {})[side] = key
    # The vision and audio parts also have layers with these names.
    text = {re.sub(r"^.*?\b(layers\.\d+\..+)\.weight$", r"\1", k): k for k in base
            if re.search(r"(?:^|language_model\.|^model\.)layers\.\d+\..+\.weight$", k) and "vision" not in k and "audio" not in k}
    out = []
    for layer, p in sorted(pairs.items()):
        target = text.get(layer)
        if target is None or set(p) != {"A", "B"}:
            raise SystemExit(f"{layer} is in the adapter but not in the base model. Was it trained on another model?")
        rows, cols = base[target]["shape"]
        a, b = adapter[p["A"]]["shape"], adapter[p["B"]]["shape"]
        if a[1] != cols or b[0] != rows or a[0] != b[1]:
            raise SystemExit(f"{layer}: the sizes do not match")
        if base[target]["dtype"] != "BF16" or {adapter[p[s]]["dtype"] for s in "AB"} != {"F32"}:
            raise SystemExit(f"{layer}: expected a BF16 model and an F32 adapter")
        out.append((target, p["A"], p["B"]))
    return out


def torch_add(weight: bytes, a: bytes, b: bytes, shape: list, rank: int, scale: float) -> bytes:
    """weight + scale * (B x A), all as raw little-endian bytes."""
    import torch

    w = torch.frombuffer(bytearray(weight), dtype=torch.bfloat16).reshape(shape).to(torch.float32)
    x = torch.frombuffer(bytearray(a), dtype=torch.float32).reshape(rank, shape[1])
    y = torch.frombuffer(bytearray(b), dtype=torch.float32).reshape(shape[0], rank)
    merged = (w + scale * (y @ x)).to(torch.bfloat16)
    if not torch.isfinite(merged).all():
        raise SystemExit("The merged layer holds a number that is not finite. The training run is broken.")
    return bytes(merged.contiguous().view(torch.uint8).numpy())


def merge(base_dir: Path, adapter_dir: Path, out_dir: Path, add=torch_add) -> int:
    source = base_dir / "model.safetensors"
    config = json.loads((adapter_dir / "adapter_config.json").read_text("utf-8"))
    if config.get("use_dora") or config.get("use_rslora") or config.get("rank_pattern") or config.get("alpha_pattern"):
        raise SystemExit("Only a plain LoRA adapter can be merged here.")
    scale = config["lora_alpha"] / config["r"]
    head, start = read_header(source)
    lora_file = adapter_dir / "adapter_model.safetensors"
    lora, lora_start = read_header(lora_file)
    todo = plan(head, lora)  # checked before the big copy

    need = source.stat().st_size
    out_dir.mkdir(parents=True, exist_ok=True)
    if shutil.disk_usage(out_dir).free < need + 2 * 1024**3:
        raise SystemExit(f"Not enough free space: {need / 1e9:.0f} GB are needed in {out_dir}")
    for f in base_dir.iterdir():
        if f.is_file() and f.name != source.name:
            shutil.copy2(f, out_dir / f.name)
    # A stopped merge leaves only the .part file, which can never be mistaken for a finished model.
    part, final = out_dir / "model.safetensors.part", out_dir / "model.safetensors"
    final.unlink(missing_ok=True)
    print(f"Copying {need / 1e9:.1f} GB ...")
    shutil.copyfile(source, part)

    def raw(f, entry: dict, begin: int) -> bytes:
        lo, hi = entry["data_offsets"]
        f.seek(begin + lo)
        return f.read(hi - lo)

    with part.open("r+b") as out, lora_file.open("rb") as lf:
        for n, (target, ka, kb) in enumerate(todo, 1):
            merged = add(raw(out, head[target], start), raw(lf, lora[ka], lora_start), raw(lf, lora[kb], lora_start), head[target]["shape"], config["r"], scale)
            lo, hi = head[target]["data_offsets"]
            assert len(merged) == hi - lo
            out.seek(start + lo)
            out.write(merged)
            print(f"\rMerged {n}/{len(todo)} layers", end="", flush=True)
    part.replace(final)
    print(f"\nWritten to {out_dir}")
    return len(todo)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ("base", "adapter", "out"):
        ap.add_argument(f"--{name}", type=Path, required=True)
    args = ap.parse_args()
    sys.exit(0 if merge(args.base, args.adapter, args.out) else 1)
