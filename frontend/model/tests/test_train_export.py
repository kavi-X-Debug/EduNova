"""The parts of training and export that need no graphics card and no big packages."""
import json
import struct

import pytest

import run
import train
from export import merge_lora as ml


class Tok:
    """One token per character."""

    def apply_chat_template(self, messages, tokenize, add_generation_prompt, enable_thinking):
        assert not tokenize and add_generation_prompt and not enable_thinking
        return "".join(f"[{m['role'][0]}]{m['content']}" for m in messages) + "[m]"

    def __call__(self, text, add_special_tokens):
        assert not add_special_tokens
        return {"input_ids": [ord(c) for c in text]}


MESSAGES = [{"role": "system", "content": "rules"}, {"role": "user", "content": "why?"}, {"role": "assistant", "content": " Because. "}]


def test_only_the_reply_is_learned():
    e = train.encode(Tok(), MESSAGES, 100)
    learned = "".join(chr(t) for t in e["labels"] if t != train.IGNORE)
    assert learned == "Because.<turn|>" and len(e["labels"]) == len(e["input_ids"])
    where, what = train.positions(e["labels"])
    assert [e["input_ids"][p + 1] for p in where] == what
    assert chr(e["input_ids"][where[0]]) == "]", "the first word is predicted from the end of the prompt"


def test_too_long_is_left_out_not_cut():
    assert train.encode(Tok(), MESSAGES, 20) is None


def test_order_and_learning_rate():
    assert train.order(50, 6, 0) == train.order(50, 6, 0) != train.order(50, 6, 1)
    cfg = train.Config()
    rates = [train.lr_at(s, 100, cfg) for s in range(100)]
    assert max(rates) == cfg.lr and rates[0] < cfg.lr / 2 and 0 <= rates[-1] < cfg.lr / 50


def test_stops_when_there_is_no_progress():
    state, seen = {"step": 0, "best": None}, []
    for now in (2.0, 1.5, 1.499, 1.498, 1.6, 1.497):
        state, better, stop = train.judge(state, now, 4, 0.005)
        seen.append((better, stop))
    assert seen == [(True, False), (True, False), (True, False), (True, False), (False, False), (True, True)]
    assert state["best"] == 1.497 and state["waited"] == 4
    assert train.judge({"step": 1, "best": 1.0, "mark": 1.0, "waited": 99}, 2.0, 0, 0.005)[2] is False, "patience 0 never stops"
    assert train.judge({"step": 1, "best": 1.0}, 0.5, 4, 0.005)[1], "a checkpoint of an older version has no mark"


def test_estimates():
    cfg = train.Config()
    parts = train.memory_parts(train.E4B, cfg, 400)
    assert 1.5 < parts["decoder in 4 bits"] < 2.6 and 5 < sum(parts.values()) < 9
    assert sum(train.memory_parts(train.E4B, train.Config(max_len=1024), 400).values()) < sum(parts.values())
    slow, fast = (train.seconds_each(train.E4B, 1300, 200, 0.3, f) for f in (False, True))
    assert 0.55 < fast / slow < 0.7
    few, many = train.guess_tokens("පාඩම" * 10)
    assert few < many


def test_dry_run(tmp_path, capsys):
    import build_dataset
    from pathlib import Path
    build_dataset.main(["--lessons", str(Path(__file__).parent / "fixtures/lessons"), "--out", str(tmp_path)])
    capsys.readouterr()
    assert train.main(["--dry-run", "--data", str(tmp_path)]) == 0
    out = capsys.readouterr().out
    assert "not measured" in out and "a guess" in out and "hours" in out


def test_checkpoints(tmp_path):
    for name in ("step-25", "step-100", "step-125.tmp"):
        (tmp_path / name).mkdir()
        (tmp_path / name / "state.json").write_text("{}")
    (tmp_path / "step-150").mkdir()  # no state: not finished
    assert train.newest_checkpoint(tmp_path).name == "step-100"
    (tmp_path / "config.json").write_text(json.dumps({"lr": 1}))
    train.check_same_run(tmp_path, {"lr": 1})
    with pytest.raises(SystemExit, match="lr"):
        train.check_same_run(tmp_path, {"lr": 2})


def test_without_pytorch_the_message_is_clear():
    try:
        import torch  # noqa: F401
        pytest.skip("PyTorch is installed")
    except ImportError:
        pass
    with pytest.raises(SystemExit, match="run.py setup"):
        train.need_cuda()


# ---- Merging, with plain Python numbers instead of PyTorch ----
def bf16(values):
    return b"".join(struct.pack("<f", v)[2:] for v in values)


def from_bf16(raw):
    return [struct.unpack("<f", b"\0\0" + raw[i:i + 2])[0] for i in range(0, len(raw), 2)]


def plain_add(weight, a, b, shape, rank, scale):
    w, x, y = from_bf16(weight), struct.unpack(f"<{len(a) // 4}f", a), struct.unpack(f"<{len(b) // 4}f", b)
    rows, cols = shape
    return bf16([w[i * cols + j] + scale * sum(y[i * rank + k] * x[k * cols + j] for k in range(rank)) for i in range(rows) for j in range(cols)])


def write(path, tensors):
    head, data = {}, b""
    for name, (dtype, shape, raw) in tensors.items():
        head[name] = {"dtype": dtype, "shape": shape, "data_offsets": [len(data), len(data) + len(raw)]}
        data += raw
    h = json.dumps({"__metadata__": {"format": "pt"}, **head}).encode()
    path.write_bytes(struct.pack("<Q", len(h)) + h + data)


def make(tmp_path, layer="model.layers.1.mlp.up_proj"):
    base, adapter = tmp_path / "base", tmp_path / "adapter"
    base.mkdir(), adapter.mkdir()
    write(base / "model.safetensors", {
        "model.vision_tower.layers.1.mlp.up_proj.weight": ("BF16", [2, 3], bf16([9] * 6)),
        "model.language_model.layers.0.mlp.up_proj.weight": ("BF16", [2, 3], bf16([7] * 6)),
        "model.language_model.layers.1.mlp.up_proj.weight": ("BF16", [2, 3], bf16([1, 2, 3, 4, 5, 6])),
    })
    (base / "config.json").write_text("{}")
    f32 = lambda *v: struct.pack(f"<{len(v)}f", *v)
    write(adapter / "adapter_model.safetensors", {
        f"base_model.model.{layer}.lora_A.weight": ("F32", [1, 3], f32(1, 0, 2)),
        f"base_model.model.{layer}.lora_B.weight": ("F32", [2, 1], f32(1, -1)),
    })
    (adapter / "adapter_config.json").write_text(json.dumps({"r": 1, "lora_alpha": 2}))
    return base, adapter


def test_merge_changes_only_the_trained_layer(tmp_path):
    base, adapter = make(tmp_path)
    before = (base / "model.safetensors").read_bytes()
    assert ml.merge(base, adapter, tmp_path / "out", add=plain_add) == 1
    head, start = ml.read_header(tmp_path / "out/model.safetensors")
    raw = (tmp_path / "out/model.safetensors").read_bytes()
    get = lambda k: from_bf16(raw[start + head[k]["data_offsets"][0]:start + head[k]["data_offsets"][1]])
    assert get("model.language_model.layers.1.mlp.up_proj.weight") == [3, 2, 7, 2, 5, 2]
    assert get("model.language_model.layers.0.mlp.up_proj.weight") == [7] * 6
    assert get("model.vision_tower.layers.1.mlp.up_proj.weight") == [9] * 6
    assert (base / "model.safetensors").read_bytes() == before and (tmp_path / "out/config.json").exists()


def test_adapter_of_another_model_is_refused_before_copying(tmp_path):
    base, adapter = make(tmp_path, "model.layers.5.mlp.up_proj")
    with pytest.raises(SystemExit, match="another model"):
        ml.merge(base, adapter, tmp_path / "out", add=plain_add)
    assert not (tmp_path / "out").exists()


def test_modelfile():
    text = run.modelfile(run.OUT / "nova.gguf", "e4b", "nova")
    assert "{" not in text and "RENDERER gemma4" in text and "Apache License" in text and "google/gemma-4-E4B-it" in text and "\\" not in text


def test_downloads_wait_for_yes(capsys, monkeypatch):
    monkeypatch.setattr(run.subprocess, "run", lambda *a, **k: pytest.fail("ran a command"))
    monkeypatch.setattr(run.urllib.request, "urlopen", lambda *a, **k: pytest.fail("went online"))
    for step in ("setup", "download", "tools"):
        assert run.main([step]) == 0
        assert "Nothing was downloaded" in capsys.readouterr().out


def test_everything_stays_on_this_drive():
    env = run.environment()
    for name in ("TEMP", "TMP", "HF_HOME", "OLLAMA_MODELS"):
        assert env[name].startswith(str(run.ROOT)), name
