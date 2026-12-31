"""QLoRA training for an 8 GB NVIDIA card on Windows.

    python model/train.py --dry-run     check the data and settings, nothing to install
    python model/train.py --selftest    a tiny made-up model through every step (needs the packages, not the big model)
    python model/train.py --check       load the real model, do a few steps, report memory and time
    python model/train.py               train; run it again after a stop and it goes on from the last checkpoint

How Gemma 4 E4B fits in 8 GB:
  * the decoder is loaded in 4 bits (about 2.3 GB) and only small LoRA layers are trained;
  * its per-layer embedding table (5.6 GB) is never changed, so it stays in the file on disk and each step reads only
    the rows of its own words;
  * answers are scored only where Nova speaks. Scoring every word against 262,144 entries would need about 2 GB more.
"""
from __future__ import annotations

import argparse
import dataclasses
import gc
import hashlib
import json
import math
import os
import random
import shutil
import sys
import time
from pathlib import Path

from evaluate import pick
from nova_common import ROOT, read_jsonl

BASES = {"e4b": "gemma-4-E4B-it", "e2b": "gemma-4-E2B-it"}
# The seven layers that Google's guide trains, in the text part only.
TARGETS = r".*\blayers\.\d+\.(?:self_attn\.(?:q|k|v|o)_proj|mlp\.(?:gate|up|down)_proj)"
IGNORE = -100


@dataclasses.dataclass
class Config:
    base: str = str(ROOT / "cache/base/gemma-4-E4B-it")
    data: str = str(ROOT / "out/dataset")
    out: str = str(ROOT / "out/run")
    seed: int = 6
    epochs: float = 1.0
    max_len: int = 2048
    rank: int = 16
    alpha: int = 32
    dropout: float = 0.05  # Google's guide has 0; our replies share many sentences, so a little helps against learning them by heart
    lr: float = 1e-4  # half of the guide's 2e-4, because this is a longer run
    weight_decay: float = 0.01
    warmup: float = 0.05
    accumulate: int = 8
    clip: float = 1.0
    save_every: int = 50  # optimizer steps
    val_limit: int = 90
    patience: int = 4  # stop after this many checks in a row without real progress; 0 = never
    progress: float = 0.005  # real progress: the validation loss is this part lower
    fast: int = 1  # 1 = the last 18 layers work only on Nova's words; the result is the same (the self test compares them)


# ---- Data ----
def encode(tok, messages: list[dict], max_len: int) -> dict | None:
    """Token ids and labels. Only Nova's last reply and its end mark have labels. None when it is too long: a cut
    lesson or a cut reply would teach the wrong thing."""
    prompt = tok.apply_chat_template(messages[:-1], tokenize=False, add_generation_prompt=True, enable_thinking=False)
    ids = tok(prompt, add_special_tokens=False)["input_ids"]
    reply = tok(messages[-1]["content"].strip() + "<turn|>", add_special_tokens=False)["input_ids"]
    if len(ids) + len(reply) > max_len:
        return None
    return {"input_ids": ids + reply, "labels": [IGNORE] * len(ids) + reply}


def positions(labels: list[int]) -> tuple[list[int], list[int]]:
    """Where to look and what should be there: the model at place i predicts the token at i + 1."""
    pairs = [(i - 1, t) for i, t in enumerate(labels) if t != IGNORE]
    return [p for p, _ in pairs], [t for _, t in pairs]


def order(n: int, seed: int, epoch: int) -> list[int]:
    out = list(range(n))
    random.Random(f"{seed}:{epoch}").shuffle(out)
    return out


def lr_at(step: int, total: int, cfg: Config) -> float:
    warm = max(1, round(total * cfg.warmup))
    if step < warm:
        return cfg.lr * (step + 1) / warm
    return cfg.lr * 0.5 * (1 + math.cos(math.pi * (step - warm) / max(1, total - warm)))


def judge(state: dict, now: float, patience: int, progress: float) -> tuple[dict, bool, bool]:
    """(new state, is it the best so far, time to stop). Tiny improvements are kept, but do not count as progress."""
    best, mark = state.get("best"), state.get("mark")
    better = best is None or now < best
    moved = mark is None or now < mark * (1 - progress)
    waited = 0 if moved else state.get("waited", 0) + 1
    return {**state, "best": now if better else best, "mark": now if moved else mark, "waited": waited}, better, bool(patience) and waited >= patience


# ---- Estimates, without PyTorch ----
# google/gemma-4-E4B-it, config.json. Another size is read from its own config.json after the download.
E4B = {"num_hidden_layers": 42, "num_kv_shared_layers": 18, "hidden_size": 2560, "intermediate_size": 10240, "num_attention_heads": 8, "num_key_value_heads": 2,
       "head_dim": 256, "vocab_size": 262144, "hidden_size_per_layer_input": 256}
CHARS = {"latin": (3.5, 4.5), "other": (1.5, 3.0)}  # letters in one token, (few, many). A guess: the tokenizer is not there before the download
CARD_FLOPS = 5.46e12  # RTX 2070 Max-Q: 2304 cores x 2 x 1.185 GHz
CARD_SHARE = (0.15, 0.45)  # the part of that speed training may reach. A guess: this card has no fast bfloat16


def guess_tokens(text: str) -> tuple[float, float]:
    """(fewest, most) tokens in a text."""
    latin = sum(ord(c) < 0x250 for c in text)
    return latin / CHARS["latin"][1] + (len(text) - latin) / CHARS["other"][1], latin / CHARS["latin"][0] + (len(text) - latin) / CHARS["other"][0]


def shape_of(base: Path) -> dict | None:
    f = base / "config.json"
    if f.exists():
        c = json.loads(f.read_text("utf-8"))
        c = c.get("text_config", c)
        return {k: c[k] for k in E4B} if all(k in c for k in E4B) else None
    return dict(E4B) if "E4B" in base.name else None


def layer_params(m: dict) -> int:
    h, one = m["hidden_size"], m["head_dim"]
    return 3 * h * m["intermediate_size"] + 2 * h * one * (m["num_attention_heads"] + m["num_key_value_heads"])


def memory_parts(m: dict, cfg: Config, reply: int) -> dict[str, float]:
    """GB on the card for one example of max_len tokens with `reply` tokens to learn."""
    layers, h, ff, vocab, length = m["num_hidden_layers"], m["hidden_size"], m["intermediate_size"], m["vocab_size"], cfg.max_len
    lora = layers * cfg.rank * (3 * (h + ff) + 2 * (h + m["head_dim"] * m["num_attention_heads"]) + 2 * (h + m["head_dim"] * m["num_key_value_heads"]))
    return {k: v / 1e9 for k, v in {
        "decoder in 4 bits": layers * layer_params(m) * 0.52,
        "word table, 16 bits": vocab * h * 2,
        "small layers, 16 bits": 2 * layers * h * m["hidden_size_per_layer_input"] * 3,
        "LoRA, its gradients and optimizer": lora * 10,
        "saved between layers": layers * length * h * 2,
        "work in one layer": 6 * length * ff * 2 + 3 * m["num_attention_heads"] * length**2 * 2,
        "scores for Nova's words": reply * vocab * 6,
        "PyTorch and CUDA": 0.8e9,
        "Windows and open programs": 0.6e9,
    }.items()}


def seconds_each(m: dict, length: float, reply: float, share: float, fast: bool) -> float:
    """Forward, forward again (checkpointing) and backward: three times 2 x numbers x tokens."""
    shared = m["num_kv_shared_layers"]
    work = (m["num_hidden_layers"] - shared) * length + shared * (reply if fast else length)
    return 3 * 2 * layer_params(m) * work / (CARD_FLOPS * share)


def estimate(cfg: Config, rows: list[dict]) -> None:
    m = shape_of(Path(cfg.base))
    if not m:
        print("No estimate for this model before it is downloaded.")
        return
    sizes = [(guess_tokens("".join(x["content"] for x in r["messages"])), guess_tokens(r["messages"][2]["content"])) for r in rows]
    parts = memory_parts(m, cfg, round(max(r[1] for _, r in sizes)))
    print(f"\nMemory for the longest example ({cfg.max_len} tokens), worked out from the sizes of the layers, not measured:")
    for name, gb in parts.items():
        print(f"  {name:<36}{gb:5.1f} GB")
    total = sum(parts.values())
    print(f"  {'together':<36}{total:5.1f} GB of 8.6 GB" + ("" if total < 8.2 else "   TOO TIGHT: use --max-len 1536"))
    low = sum(seconds_each(m, l[0], r[0], CARD_SHARE[1], bool(cfg.fast)) for l, r in sizes) * cfg.epochs / 3600
    high = sum(seconds_each(m, min(l[1], cfg.max_len), r[1], CARD_SHARE[0], bool(cfg.fast)) for l, r in sizes) * cfg.epochs / 3600
    print(f"\nTime for the whole training: somewhere between {low:.0f} and {high:.0f} hours, plus the validation checks.\n"
          f"  How: tokens (guessed from the letters) x size of the layers x 3 passes, on a card that reaches {CARD_SHARE[0]:.0%} to {CARD_SHARE[1]:.0%} of its\n"
          "  5.46 TFLOPS (a guess). `python model/run.py check` measures the real time. Early stopping can make it shorter.\n")


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def dry_run(cfg: Config) -> int:
    """Everything that can be checked without PyTorch."""
    ok = True
    for split in ("train", "val", "test"):
        f = Path(cfg.data) / f"{split}.jsonl"
        if not f.exists():
            print(f"MISSING {f}. Run: python model/build_dataset.py")
            return 1
        rows = read_jsonl(f)
        long = {r["locale"]: 0 for r in rows}
        for r in rows:
            long[r["locale"]] += guess_tokens("".join(m["content"] for m in r["messages"]))[1] > cfg.max_len
        if split == "train" and any(long.values()):
            print(f"      at worst too long for {cfg.max_len} tokens and left out: {long} (a guess, check shows the real number)")
        good = all([m["role"] for m in r["messages"]] == ["system", "user", "assistant"] and r["messages"][2]["content"].strip() for r in rows)
        longest = max((sum(len(m["content"]) for m in r["messages"]) for r in rows), default=0)
        print(f"{split:<6}{len(rows):>6} examples, longest {longest} characters" + ("" if good else "  BROKEN ROWS"))
        ok &= good and (bool(rows) or split == "test")
        if split == "train":
            steps = math.ceil(len(rows) * cfg.epochs / cfg.accumulate)
            train_rows = rows
            print(f"      {steps} training steps of {cfg.accumulate} examples, a checkpoint each {cfg.save_every} steps")
    if ok:
        estimate(cfg, train_rows)
    base = Path(cfg.base) / "model.safetensors"
    print(f"base model: {base if base.exists() else 'not downloaded yet'}")
    print(json.dumps(dataclasses.asdict(cfg), indent=1))
    print("Dry run is fine." if ok else "Dry run found a problem.")
    return 0 if ok else 1


# ---- The model ----
def need_cuda():
    try:
        import torch
    except ImportError:
        raise SystemExit("PyTorch is not installed. Run: python model/run.py setup")
    if not torch.cuda.is_available():
        raise SystemExit(
            "Training needs an NVIDIA card, and PyTorch cannot see one.\n"
            f"  PyTorch {torch.__version__}: " + ("this is the version without CUDA. Run: python model/run.py setup" if "+cpu" in torch.__version__ or not torch.version.cuda
                                                  else "check that nvidia-smi works, then restart the computer."))
    return torch


def table_from_file(path: Path, scale: float, device):
    """Stands in for `embed_tokens_per_layer`: reads the rows it needs from the model file and sends them to the card."""
    import mmap
    import warnings

    import torch
    from export.merge_lora import read_header

    head, start = read_header(path)
    name = next(k for k in head if k.endswith("embed_tokens_per_layer.weight"))
    entry = head[name]
    if entry["dtype"] != "BF16":
        raise SystemExit(f"{name} should be BF16")

    class Table(torch.nn.Module):
        def __init__(self):
            super().__init__()
            with path.open("rb") as f:
                self.map = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
            rows, cols = entry["shape"]
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")  # PyTorch notes that the memory is read-only; nothing writes to it
                self.rows = torch.frombuffer(self.map, dtype=torch.bfloat16, count=rows * cols, offset=start + entry["data_offsets"][0]).reshape(rows, cols)

        def forward(self, ids):
            picked = self.rows[ids.reshape(-1).cpu()].reshape(*ids.shape, -1)
            return picked.to(device) * scale

    return Table()


def load(cfg: Config, adapter: Path | None = None, four_bit: bool = True):
    torch = need_cuda()
    from peft import LoraConfig, PeftModel, get_peft_model
    from transformers import AutoTokenizer, BitsAndBytesConfig, Gemma4ForCausalLM

    base = Path(cfg.base)
    if not (base / "model.safetensors").exists():
        raise SystemExit(f"The base model is not in {base}. Run: python model/run.py download")
    tok = AutoTokenizer.from_pretrained(base, local_files_only=True)
    # RTX 20 cards have no fast bfloat16, but PyTorch can still compute with it. float16 is faster and overflows with Gemma.
    quant = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16,
                               llm_int8_enable_fp32_cpu_offload=True, llm_int8_skip_modules=["lm_head", "per_layer_model_projection", "per_layer_input_gate", "per_layer_projection"])
    on_card = ("model.embed_tokens", "model.layers", "model.norm", "model.rotary_emb", "model.per_layer_model_projection", "model.per_layer_projection_norm", "lm_head")
    model = Gemma4ForCausalLM.from_pretrained(
        base, local_files_only=True, dtype=torch.bfloat16, attn_implementation="sdpa", quantization_config=quant if four_bit else None,
        device_map={**{name: 0 for name in on_card}, "model.embed_tokens_per_layer": "cpu"})
    text = model.config.get_text_config()
    model.model.embed_tokens_per_layer = table_from_file(base / "model.safetensors", text.hidden_size_per_layer_input**0.5, torch.device("cuda:0"))
    gc.collect()
    torch.cuda.empty_cache()

    for p in model.parameters():
        p.requires_grad_(False)
    model.config.use_cache = False
    model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
    if adapter:
        model = PeftModel.from_pretrained(model, adapter, is_trainable=True)
    else:
        model = get_peft_model(model, LoraConfig(r=cfg.rank, lora_alpha=cfg.alpha, lora_dropout=cfg.dropout, bias="none", task_type="CAUSAL_LM", target_modules=TARGETS))
    for p in model.parameters():
        if p.requires_grad:
            p.data = p.data.float()  # small numbers would be lost in 16 bits
    return torch, tok, model


def masks(torch, length: int, window: int, device) -> dict:
    """Who may look at whom, spelled out. The model needs this to run its last layers on the last tokens only."""
    full = torch.ones(length, length, dtype=torch.bool, device=device).tril()
    near = full.triu(1 - window)
    return {"full_attention": full[None, None], "sliding_attention": near[None, None]}


def loss_of(torch, model, example: dict, fast: bool = True):
    """The mean loss over Nova's words only."""
    from torch.utils.checkpoint import checkpoint

    ids = torch.tensor([example["input_ids"]], device="cuda:0")
    where, what = positions(example["labels"])
    n, length = len(where), ids.shape[1]
    if fast and where == list(range(length - n - 1, length - 1)):
        # The last layers read the keys and values of earlier ones, so they only need the end of the text: the reply.
        window = model.config.get_text_config().sliding_window
        more = {"attention_mask": masks(torch, length, window, ids.device), "logits_to_keep": n + 1}
    else:
        more = {"attention_mask": torch.ones_like(ids), "logits_to_keep": torch.tensor(where, device="cuda:0")}
    with torch.autocast("cuda", dtype=torch.bfloat16):
        logits = model(input_ids=ids, use_cache=False, **more).logits[0]
    if logits.shape[0] != (n + 1 if isinstance(more["logits_to_keep"], int) else n):
        raise SystemExit("The model did not return one line per word of the reply. This transformers version works differently; use requirements.txt.")
    target = torch.tensor(what, device="cuda:0")
    # 64 words at a time: all at once in 32 bits needs about twice the memory.
    part = lambda x, y: torch.nn.functional.cross_entropy(x.float(), y, reduction="sum")
    return sum(checkpoint(part, logits[i:min(i + 64, n)], target[i:i + 64], use_reentrant=False) for i in range(0, n, 64)) / n


def val_loss(torch, model, rows: list[dict], fast: bool = True) -> float:
    model.eval()
    with torch.no_grad():
        out = sum(loss_of(torch, model, r, fast).item() for r in rows) / len(rows)
    model.train()
    return out


# ---- Checkpoints ----
def save(torch, model, optimizer, folder: Path, state: dict) -> None:
    """Written next to the target and then renamed, so a power cut never leaves half a checkpoint."""
    tmp = folder.with_name(folder.name + ".tmp")
    shutil.rmtree(tmp, ignore_errors=True)
    model.save_pretrained(tmp, save_embedding_layers=False)
    torch.save({"optimizer": optimizer.state_dict(), "rng": torch.get_rng_state(), "cuda_rng": torch.cuda.get_rng_state_all()}, tmp / "optimizer.pt")
    (tmp / "state.json").write_text(json.dumps(state, indent=1), "utf-8")
    shutil.rmtree(folder, ignore_errors=True)
    tmp.rename(folder)


def newest_checkpoint(out: Path) -> Path | None:
    found = [p for p in out.glob("step-*") if p.suffix != ".tmp" and (p / "state.json").exists()]
    return max(found, key=lambda p: int(p.name.split("-")[1]), default=None)


def run_identity(cfg: Config) -> dict:
    """What must be the same for a run to go on: the settings and the data."""
    d = dataclasses.asdict(cfg)
    return {**{k: v for k, v in d.items() if k not in ("out", "save_every", "patience", "progress", "fast")}, "train_sha256": digest(Path(cfg.data) / "train.jsonl")}


def check_same_run(out: Path, identity: dict) -> None:
    f = out / "config.json"
    if f.exists():
        old = json.loads(f.read_text("utf-8"))
        changed = [k for k in identity if old.get(k) != identity[k]]
        if changed:
            raise SystemExit(f"{out} holds a run with other settings or data ({', '.join(changed)}).\nUse --out model/out/run2 for a new run, or delete that folder.")


def advice_when_full(e: BaseException) -> None:
    if "out of memory" in str(e).lower():
        raise SystemExit("\nThe graphics card is full. Close the browser and other programs, then try, in this order:\n"
                         "  --max-len 1536        (long lessons are then left out)\n  --base model/cache/base/gemma-4-E2B-it        (the smaller model)") from None
    raise e


# ---- Training ----
def train(cfg: Config, only_steps: int | None = None) -> int:
    out = Path(cfg.out)
    identity = run_identity(cfg)
    checking = only_steps is not None
    if not checking:
        check_same_run(out, identity)
    need_cuda()
    last = None if checking else newest_checkpoint(out)
    state = json.loads((last / "state.json").read_text("utf-8")) if last else {"step": 0, "best": None}
    if state.get("stopped"):
        print(f"This run is finished: it stopped early at step {state['step']}. The best adapter is in {out / 'best'}")
        return 0
    random.seed(cfg.seed)
    import torch as t
    t.manual_seed(cfg.seed)
    torch, tok, model = load(cfg, last)

    data = {}
    for split in ("train", "val"):
        rows = read_jsonl(Path(cfg.data) / f"{split}.jsonl")
        if split == "val":  # the same number of each language and kind of question
            rows = pick(rows, cfg.val_limit)
        coded = [encode(tok, r["messages"], cfg.max_len) for r in rows]
        data[split] = [c for c in coded if c]
        lengths = sorted(len(c["input_ids"]) for c in data[split]) or [0]
        print(f"{split}: {len(data[split])} examples, {len(rows) - len(data[split])} left out (longer than {cfg.max_len} tokens), middle {lengths[len(lengths) // 2]}, longest {lengths[-1]} tokens")
        by = {r["locale"]: 0 for r in rows}
        for r, c in zip(rows, coded):
            by[r["locale"]] += c is None
        if any(by.values()):
            print("  left out by language:", by)
    if not data["train"] or not data["val"]:
        raise SystemExit("No training or no validation examples are left.")
    if checking:  # the longest ones show the most memory that will be needed
        data["train"].sort(key=lambda c: -len(c["input_ids"]))
    val, usual = data["val"], sum(len(c["input_ids"]) for c in data["train"]) / len(data["train"])

    from bitsandbytes.optim import AdamW8bit
    params = [p for p in model.parameters() if p.requires_grad]
    print(f"{sum(p.numel() for p in params) / 1e6:.1f} million trained numbers")
    optimizer = AdamW8bit(params, lr=cfg.lr, weight_decay=cfg.weight_decay)
    if last:
        saved = torch.load(last / "optimizer.pt", map_location="cpu", weights_only=True)
        optimizer.load_state_dict(saved["optimizer"])
        torch.set_rng_state(saved["rng"])
        torch.cuda.set_rng_state_all(saved["cuda_rng"])
        print(f"Going on from step {state['step']}")

    n = len(data["train"])
    total = max(1, math.ceil(n * cfg.epochs / cfg.accumulate))
    if not checking:
        out.mkdir(parents=True, exist_ok=True)
        (out / "config.json").write_text(json.dumps(identity, indent=1), "utf-8")
    model.train()
    bad, began, first = 0, time.time(), state["step"]
    for step in range(first, only_steps if checking else total):
        for group in optimizer.param_groups:
            group["lr"] = lr_at(step, total, cfg)
        running, used = 0.0, 0
        for k in range(step * cfg.accumulate, (step + 1) * cfg.accumulate):
            i = k % n if checking else order(n, cfg.seed, k // n)[k % n]
            loss = loss_of(torch, model, data["train"][i], bool(cfg.fast))
            if not torch.isfinite(loss):
                continue
            (loss / cfg.accumulate).backward()
            running, used = running + loss.item(), used + 1
        norm = torch.nn.utils.clip_grad_norm_(params, cfg.clip)
        if used and torch.isfinite(norm):
            optimizer.step()
            bad = 0
        else:
            bad += 1
            if bad == 3:
                raise SystemExit("Three steps in a row gave numbers that are not finite. Stopped. Try a lower --lr.")
        optimizer.zero_grad(set_to_none=True)

        done = step + 1
        each = (time.time() - began) / (done - first)
        peak = torch.cuda.max_memory_allocated() / 1e9
        print(f"step {done}/{total}  loss {running / max(1, used):.3f}  {each:.0f} s a step, about {each * (total - done) / 3600:.1f} h left, {peak:.1f} GB", flush=True)
        if checking:
            continue
        if done % cfg.save_every == 0 or done == total:
            now = val_loss(torch, model, val, bool(cfg.fast))
            state, better, stop = judge(state, now, cfg.patience, cfg.progress)
            state = {**state, "step": done, "stopped": stop}
            print(f"  validation loss {now:.3f}" + ("  (best so far)" if better else ""))
            with (out / "log.jsonl").open("a", encoding="utf-8") as f:
                f.write(json.dumps({"step": done, "train": running / max(1, used), "val": now}) + "\n")
            if better:
                save(torch, model, optimizer, out / "best", state)
            save(torch, model, optimizer, out / f"step-{done}", state)
            for old in sorted(out.glob("step-*"), key=lambda p: int(p.name.split("-")[1].split(".")[0]))[:-2]:
                shutil.rmtree(old, ignore_errors=True)
            if stop:
                print(f"Stopped early: no real progress in the last {cfg.patience} checks.")
                break
    if checking:
        each = (time.time() - began) / only_steps
        tried = [len(c["input_ids"]) for c in data["train"][: only_steps * cfg.accumulate]]
        most = each * total / 3600
        print(f"\nIt fits. Highest use {torch.cuda.max_memory_allocated() / 1e9:.1f} GB. These were the longest examples. The whole training would take about "
              f"{most * usual * len(tried) / sum(tried):.0f} hours, {most:.0f} at most, plus the validation checks.\nToo long? Add --epochs 0.5 to the train step.")
    else:
        print(f"\nDone. The best adapter is in {out / 'best'}")
    return 0


# ---- Self test with a tiny made-up model ----
def selftest() -> int:
    """Runs the parts that depend on library versions, before the big download: table from file, loss mask, saving, merging."""
    torch = need_cuda()
    import tempfile

    from peft import LoraConfig, get_peft_model
    from transformers import Gemma4ForCausalLM, Gemma4TextConfig
    from export.merge_lora import merge

    torch.manual_seed(1)
    small = Gemma4TextConfig(vocab_size=128, vocab_size_per_layer_input=128, hidden_size=32, hidden_size_per_layer_input=8, intermediate_size=64, num_hidden_layers=4,
                             num_attention_heads=2, num_key_value_heads=1, head_dim=16, global_head_dim=16, num_kv_shared_layers=2, sliding_window=6,
                             layer_types=["sliding_attention", "full_attention"] * 2, max_position_embeddings=128, pad_token_id=0, bos_token_id=2, eos_token_id=1)
    with tempfile.TemporaryDirectory(dir=ROOT / "out", ignore_cleanup_errors=True) as folder:
        base = Path(folder) / "base"
        whole = Gemma4ForCausalLM(small).to(torch.bfloat16)
        whole.save_pretrained(base)
        whole = whole.to("cuda:0").eval()
        ids = torch.tensor([[2, 5, 9, 33, 70, 12, 99, 4]], device="cuda:0")
        with torch.no_grad():
            before = whole(input_ids=ids, use_cache=False).logits
            whole.model.embed_tokens_per_layer = table_from_file(base / "model.safetensors", small.hidden_size_per_layer_input**0.5, torch.device("cuda:0"))
            after = whole(input_ids=ids, use_cache=False).logits
        assert torch.allclose(before, after, atol=1e-2), "the table read from the file gives other results"
        print("ok  the embedding table can stay on disk")

        with torch.no_grad():
            kept = whole(input_ids=ids, use_cache=False, logits_to_keep=torch.tensor([3, 5], device="cuda:0")).logits
        assert torch.allclose(kept[0], after[0, [3, 5]], atol=1e-2), "logits_to_keep works differently"
        print("ok  only Nova's words are scored")

        # As in the real model, the last two layers here use the keys and values of the earlier ones.
        example = {"input_ids": ids[0].tolist(), "labels": [IGNORE] * 5 + ids[0, 5:].tolist()}
        with torch.no_grad():
            cached = whole(input_ids=ids, use_cache=True).logits
            slow, quick = (loss_of(torch, whole, example, fast).item() for fast in (False, True))
        assert torch.allclose(after, cached, atol=1e-2), "without a cache the model gives other results; do not train with this transformers version"
        assert abs(slow - quick) < 1e-2, f"the fast way gives another loss ({slow:.4f} and {quick:.4f}); train with --fast 0"
        print("ok  the fast way gives the same loss")

        # The made-up output layer stays as it is and holds small numbers, so even perfect training cannot bring the loss
        # near 0. This is the loss when the last layer points straight at each right word: about the best possible.
        with torch.no_grad():
            head = whole.get_output_embeddings().weight.float()
            goal = ids[0, 5:]
            aim = torch.nn.functional.normalize(head[goal], dim=-1) * small.hidden_size**0.5
            best = torch.nn.functional.cross_entropy(aim @ head.T, goal).item()

        for p in whole.parameters():
            p.requires_grad_(False)
        whole.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
        model = get_peft_model(whole, LoraConfig(r=4, lora_alpha=4, bias="none", task_type="CAUSAL_LM", target_modules=TARGETS))
        params = [p for p in model.parameters() if p.requires_grad]
        for p in params:
            p.data = p.data.float()
        from bitsandbytes.optim import AdamW8bit
        optimizer = AdamW8bit(params, lr=0.02)
        model.train()
        losses = []
        for _ in range(30):
            loss = loss_of(torch, model, example)
            loss.backward()
            optimizer.step()
            optimizer.zero_grad(set_to_none=True)
            losses.append(loss.item())
        assert losses[-1] < losses[0] - 0.7 * (losses[0] - best), f"the loss does not go down enough: {losses[0]:.2f} -> {losses[-1]:.2f}, possible is about {best:.2f}"
        print(f"ok  it learns ({losses[0]:.2f} -> {losses[-1]:.2f}, the best possible is about {best:.2f}), also in 8-bit steps")

        model.eval()
        save(torch, model, optimizer, Path(folder) / "step-1", {"step": 1, "best": 1.0})
        torch.load(Path(folder) / "step-1/optimizer.pt", map_location="cpu", weights_only=True)
        with torch.no_grad():
            trained = model(input_ids=ids, use_cache=False).logits
        del model, whole
        gc.collect()  # Windows cannot delete a file that is still mapped
        merge(base, Path(folder) / "step-1", Path(folder) / "merged")
        merged = Gemma4ForCausalLM.from_pretrained(Path(folder) / "merged", dtype=torch.bfloat16).to("cuda:0").eval()
        with torch.no_grad():
            again = merged(input_ids=ids, use_cache=False).logits
        assert torch.allclose(trained.float(), again.float(), atol=0.25), "the merged model gives other results"
        assert not torch.allclose(before.float(), again.float(), atol=0.25), "the merge changed nothing"
        print("ok  saved, merged and loaded again")
        del merged, again
        gc.collect()
    print(f"\nSelf test passed on {torch.cuda.get_device_name(0)}, PyTorch {torch.__version__}")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for f in dataclasses.fields(Config):
        kind = {"str": str, "int": int, "float": float}[f.type]
        ap.add_argument("--" + f.name.replace("_", "-"), type=kind, default=f.default)
    mode = ap.add_mutually_exclusive_group()
    for flag, text in (("--dry-run", "check the data and settings only"), ("--selftest", "test every step with a tiny made-up model"), ("--check", "a few steps with the real model")):
        mode.add_argument(flag, action="store_true", help=text)
    a = vars(ap.parse_args(argv))
    dry, test, check = a.pop("dry_run"), a.pop("selftest"), a.pop("check")
    cfg = Config(**a)
    if dry:
        return dry_run(cfg)
    os.environ.setdefault("HF_HUB_OFFLINE", "1")  # nothing is downloaded or sent while training
    (ROOT / "out").mkdir(exist_ok=True)
    try:
        return selftest() if test else train(cfg, 3 if check else None)
    except (RuntimeError, MemoryError) as e:
        advice_when_full(e)
        return 1


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
