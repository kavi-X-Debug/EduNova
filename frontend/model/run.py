"""One command for each step. Everything (packages, model files, temporary files) stays inside model/ on this drive.

    python model/run.py <step> [--yes] [--print]

  setup      install the training packages into model/.venv             downloads about 2.3 GB
  selftest   try every training step with a tiny made-up model
  download   get the base model (--size e4b or e2b)                    downloads 16.0 GB or 10.3 GB
  tools      get Ollama and the llama.cpp converter                    downloads about 1.9 GB
  data       build the training data from lessons/grade6
  check      load the real model and measure memory and time
  train      train (run it again to go on after a stop)
  export     merge, convert to GGUF and make it small (--what nova or base)
  serve      start Ollama on this computer only; leave this window open
  register   add the exported model to Ollama as nova-tutor or nova-base (--what nova or base)

Steps that download something only show what they would get, until you add --yes.
--print shows the exact commands without running them.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE, OUT = ROOT / "cache", ROOT / "out"
PY = ROOT / ".venv/Scripts/python.exe"
OLLAMA_URL = "http://127.0.0.1:11434"
QUANT = "Q5_K_M"

# Fixed versions, checked on 2026-12-31. The long number after the name is what is downloaded, not "the latest".
BASES = {
    "e4b": {"repo": "google/gemma-4-E4B-it", "rev": "4ecc2ba63bcac23ba4a767fc87025b1450f84c9c", "gb": 16.0},
    "e2b": {"repo": "google/gemma-4-E2B-it", "rev": "4adf15748de9e1a0097b6274cee9c15836c41c37", "gb": 10.3},
}
LLAMA_TAG, LLAMA_COMMIT = "b13868", "23db1f55f1d47c6816542d0e1ee1c5ea574df899"
TOOLS = {
    "ollama": {"url": "https://github.com/ollama/ollama/releases/download/v0.40.26/ollama-windows-amd64.zip", "mb": 1812,
               "sha256": "29af00634c3e9122d0c48bc4973b96b5a1fd62ce359b0a25043c36c522bfc891"},
    "llama-bin": {"url": f"https://github.com/ggml-org/llama.cpp/releases/download/{LLAMA_TAG}/llama-{LLAMA_TAG}-bin-win-cpu-x64.zip", "mb": 28,
                  "sha256": "8c72f30ded5d4c4c75d79067d071652f14f6a452bfc7d51e4bf62e287bfba9be"},
    # GitHub publishes no hash for source files; the address names the exact commit.
    "llama-src": {"url": f"https://github.com/ggml-org/llama.cpp/archive/{LLAMA_COMMIT}.zip", "mb": 40, "sha256": None},
}


def environment() -> dict:
    """Nothing big may land on C:, and the packages send no usage data."""
    tmp = CACHE / "tmp"
    return {**os.environ, "TEMP": str(tmp), "TMP": str(tmp), "HF_HOME": str(CACHE / "hf"),
            "HF_HUB_DISABLE_TELEMETRY": "1", "DO_NOT_TRACK": "1", "PYTHONUTF8": "1",
            "OLLAMA_MODELS": str(CACHE / "ollama"), "OLLAMA_HOST": "127.0.0.1:11434", "OLLAMA_KEEP_ALIVE": "-1", "OLLAMA_NO_CLOUD": "1"}


class Runner:
    def __init__(self, show: bool):
        self.show = show

    def __call__(self, *command, **kw) -> None:
        line = subprocess.list2cmdline([str(c) for c in command])
        print(">", line, flush=True)
        if self.show:
            return
        for d in (CACHE / "tmp", OUT):
            d.mkdir(parents=True, exist_ok=True)
        code = subprocess.run([str(c) for c in command], env=environment(), **kw).returncode
        if code:
            raise SystemExit(f"This command stopped with an error (code {code}). The lines above say why.")


def need_space(gb: float) -> None:
    ROOT.mkdir(exist_ok=True)
    free = shutil.disk_usage(ROOT).free / 1e9
    if free < gb:
        raise SystemExit(f"This step needs about {gb:.0f} GB free on this drive; there are {free:.0f} GB.")


def need(path: Path, step: str) -> Path:
    if not path.exists():
        raise SystemExit(f"{path} is missing. First run: python model/run.py {step}")
    return path


def fetch(name: str, tool: dict) -> Path:
    folder, zip_file = CACHE / "tools" / name, CACHE / "tools" / f"{name}.zip"
    if folder.exists():
        print(f"{name}: already here")
        return folder
    zip_file.parent.mkdir(parents=True, exist_ok=True)
    print(f"{name}: {tool['url']} ({tool['mb']} MB)")
    sha, part = hashlib.sha256(), zip_file.with_suffix(".part")
    with urllib.request.urlopen(tool["url"], timeout=60) as res, part.open("wb") as f:
        while block := res.read(1 << 20):
            sha.update(block)
            f.write(block)
            print(f"\r  {f.tell() / 1e6:.0f} MB", end="", flush=True)
    print()
    if tool["sha256"] and sha.hexdigest() != tool["sha256"]:
        part.unlink()
        raise SystemExit(f"{name}: the file is not the one that was checked. It was deleted.")
    part.replace(zip_file)
    tmp = folder.with_name(name + ".tmp")
    shutil.rmtree(tmp, ignore_errors=True)
    with zipfile.ZipFile(zip_file) as z:
        z.extractall(tmp)
    tmp.rename(folder)
    zip_file.unlink()
    return folder


def find(folder: Path, name: str) -> Path:
    found = next(iter(sorted(folder.rglob(name))), None)
    return found or folder / name


def modelfile(gguf: Path, size: str, what: str) -> str:
    changes = "Changes: fine-tuned for Nova, the EduNova tutor, merged, converted to GGUF and quantised." if what == "nova" else "Changes: converted to GGUF and quantised."
    licence = (f"This model is made from {BASES[size]['repo']} by Google DeepMind, revision {BASES[size]['rev']}.\n"
               f"Licensed under the Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0\n{changes}\nNot made or approved by Google.")
    text = (ROOT / "export/Modelfile.template").read_text("utf-8")
    return text.replace("{gguf}", gguf.as_posix()).replace("{licence}", licence)


def ollama_names() -> list[str] | None:
    """Names of the models in Ollama, or None when it is not running."""
    try:
        with urllib.request.urlopen(f"{OLLAMA_URL}/api/tags", timeout=2) as res:
            return [m["name"].split(":")[0] for m in json.load(res)["models"]]
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError):
        return None


def preload(name: str) -> None:
    """Puts the model in memory now: the tutor server waits only 20 seconds for an answer."""
    body = json.dumps({"model": name, "keep_alive": -1}).encode()
    try:
        urllib.request.urlopen(urllib.request.Request(f"{OLLAMA_URL}/api/generate", body, {"Content-Type": "application/json"}), timeout=300).read()
        print(f"{name} is loaded and ready.")
    except (urllib.error.URLError, TimeoutError) as e:
        print(f"{name} could not be loaded: {e}")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("step", choices=["setup", "selftest", "download", "tools", "data", "check", "train", "export", "serve", "register"])
    ap.add_argument("--size", choices=BASES, default="e4b", help="e4b is the recommended model, e2b the smaller one")
    ap.add_argument("--what", choices=["nova", "base"], default="nova", help="export and register: our model, or the untrained one to compare with")
    ap.add_argument("--quant", default=QUANT, help="Q4_K_M is smaller, Q6_K is bigger and closer to the original")
    ap.add_argument("--keep", action="store_true", help="export and register: keep the big files in between")
    ap.add_argument("--yes", action="store_true", help="really download")
    ap.add_argument("--print", action="store_true", dest="show", help="show the commands only")
    a, more = ap.parse_known_args(argv)
    if more and a.step not in ("data", "check", "train"):
        ap.error(f"unknown: {' '.join(more)}")
    if not re.fullmatch(r"\w+", a.quant):
        ap.error("--quant must be a name such as Q5_K_M")
    run = Runner(a.show)
    base = CACHE / "base" / BASES[a.size]["repo"].split("/")[1]
    # Each size has its own folder, so the two never mix.
    run_dir = OUT / ("run" if a.size == "e4b" else "run-e2b")
    settings = ["--base", base, "--out", run_dir, *more]

    def allowed(what: str, gb: float) -> bool:
        print(f"{what}\nFree space needed: about {gb:.0f} GB.")
        if a.show:
            return True
        if not a.yes:
            print("Nothing was downloaded. Add --yes to do it.")
            return False
        need_space(gb)
        return True

    if a.step == "setup":
        if allowed("PyTorch 2.15.0 with CUDA 13.2 (2.1 GB, download.pytorch.org) and small packages (about 0.2 GB, pypi.org).", 9):
            if not PY.exists():
                run(sys.executable, "-m", "venv", ROOT / ".venv")
            run(PY, "-m", "pip", "install", "--no-cache-dir", "--retries", "20", "--resume-retries", "20", "-r", ROOT / "requirements.txt")
    elif a.step == "download":
        b = BASES[a.size]
        if allowed(f"{b['repo']} (Apache 2.0), {b['gb']} GB, huggingface.co, revision {b['rev'][:10]}.", b["gb"] + 2):
            if not a.show:
                need(PY, "setup --yes")
            run(PY, "-c", "import sys; from huggingface_hub import snapshot_download as d; d(sys.argv[1], revision=sys.argv[2], local_dir=sys.argv[3])", b["repo"], b["rev"], base)
    elif a.step == "tools":
        listing = "\n".join(f"  {t['mb']:>5} MB  {t['url']}" for t in TOOLS.values())
        if allowed(f"Ollama 0.40.26 (MIT) and llama.cpp {LLAMA_TAG} (MIT):\n{listing}", 8) and not a.show:
            for name, tool in TOOLS.items():
                fetch(name, tool)
    elif a.step == "data":
        run(sys.executable, ROOT / "build_dataset.py", *more)
    elif a.step in ("selftest", "check", "train"):
        if not a.show:
            need(PY, "setup --yes")
        run(PY, ROOT / "train.py", *(["--selftest"] if a.step == "selftest" else [*settings, *(["--check"] if a.step == "check" else [])]))
    elif a.step == "export":
        src, quantize = find(CACHE / "tools/llama-src", "convert_hf_to_gguf.py"), find(CACHE / "tools/llama-bin", "llama-quantize.exe")
        merged = OUT / "merged" if a.what == "nova" else base
        name = "nova-tutor" if a.what == "nova" else "nova-base"
        big, final = OUT / f"{name}-BF16.gguf", OUT / f"{name}-{a.quant}.gguf"
        if not a.show:
            need(src, "tools --yes"), need(quantize, "tools --yes"), need(base, "download --yes")
            need_space(BASES[a.size]["gb"] * (2 if a.what == "nova" else 1) + 2)
        if a.what == "nova":
            if not a.show:
                need(run_dir / "best", "train")
            run(PY, ROOT / "export/merge_lora.py", "--base", base, "--adapter", run_dir / "best", "--out", merged)
        run(PY, src, merged, "--outfile", big, "--outtype", "bf16")
        if a.what == "nova" and not a.keep and not a.show:
            shutil.rmtree(merged, ignore_errors=True)  # 16 GB that the next step does not need
        run(quantize, big, final, a.quant)
        file = OUT / f"Modelfile.{name}"
        print(f"> write {file}")
        if not a.show:
            file.write_text(modelfile(final, a.size, a.what), "utf-8", newline="\n")
            if not a.keep:
                big.unlink(missing_ok=True)
            print(f"Ready: {final} ({final.stat().st_size / 1e9:.1f} GB)")
    elif a.step == "serve":
        exe = find(CACHE / "tools/ollama", "ollama.exe")
        if a.show:
            print("> set OLLAMA_MODELS=" + str(CACHE / "ollama") + " & set OLLAMA_HOST=127.0.0.1:11434 & set OLLAMA_KEEP_ALIVE=-1\n>", exe, "serve")
            return 0
        need(exe, "tools --yes")
        if ollama_names() is not None:
            raise SystemExit("Ollama is already running on this computer. If it is another copy, close it first: it does not know our models.")
        process = subprocess.Popen([str(exe), "serve"], env=environment())
        try:
            for _ in range(60):
                names = ollama_names()
                if names is not None or process.poll() is not None:
                    break
                time.sleep(1)
            if names and "nova-tutor" in names:
                preload("nova-tutor")
            print("Ollama is running. Leave this window open. Ctrl+C stops it.")
            process.wait()
        except KeyboardInterrupt:
            process.terminate()
    elif a.step == "register":
        name = "nova-tutor" if a.what == "nova" else "nova-base"
        exe, file = find(CACHE / "tools/ollama", "ollama.exe"), OUT / f"Modelfile.{name}"
        if not a.show:
            need(exe, "tools --yes"), need(file, f"export --what {a.what}")
            if ollama_names() is None:
                raise SystemExit("Ollama is not running. In another window: python model/run.py serve")
        run(exe, "create", name, "-f", file)
        if not a.keep and not a.show:  # Ollama has its own copy now
            for f in OUT.glob(f"{name}-*.gguf"):
                f.unlink()
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
