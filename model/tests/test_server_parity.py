"""The prompt we train on must be the prompt the server sends, and the server must accept our replies."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from build_dataset import Builder, split_concepts
from nova_common import REPO, load_lessons, load_templates

HERE = Path(__file__).parent
LESSONS = HERE / "fixtures/lessons"
SERVER = [REPO / "server" / f for f in ("prompt.ts", "replyCheck.ts", "lessons.ts", "tutor.ts")]


@pytest.fixture(scope="module")
def checked():
    if not shutil.which("node") or not all(f.exists() for f in SERVER):
        pytest.skip("needs node and the tutor server")
    entries, _ = load_lessons(LESSONS)
    make = lambda hard: Builder(entries, split_concepts(entries, 6), load_templates(), 6, hard=hard).build()
    rows = make(False) + make(True)
    done = subprocess.run(["node", str(HERE / "server_check.mjs"), str(REPO).replace("\\", "/"), str(LESSONS)], input=json.dumps(rows), capture_output=True, encoding="utf-8")
    assert done.returncode == 0, done.stderr[-2000:]
    return rows, json.loads(done.stdout)


def test_prompt_is_the_servers_prompt(checked):
    rows, result = checked
    for row, r in zip(rows, result):
        assert r.get("same"), f"{row['id']}: server/prompt.ts changed. Copy the change to nova_common.py, then build the data and train again.\n{r.get('prompt')}"


def test_server_accepts_our_replies(checked):
    bad = [(r["id"], r["reason"]) for r in checked[1] if not r["ok"]]
    assert not bad, bad[:20]


def test_server_understands_the_question_the_same_way(checked):
    """The server guesses from the words what a child wants. For most wordings our data must use the same guess."""
    rows, result = checked
    other = [f"{row['id']}: {row['intent']} here, {r['intent']} in the server" for row, r in zip(rows, result) if (row["intent"], row["check"]) != (r["intent"], r["check"])]
    assert len(other) <= len(rows) * 0.25, other[:20]
