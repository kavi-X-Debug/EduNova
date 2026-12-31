"""Turns our lessons into chat training data for Nova. Standard library only, no internet.

    python model/build_dataset.py

Every reply is put together from the lesson text and the sentences in model/templates. The result depends only on the
lessons, the templates and --seed. Concepts are split before anything is written, so the test sets hold concepts (and
ways of asking) that training never sees. `test_hard.jsonl` has the same lessons as the test set, but the child's words
have mistakes, some of a kind that is not in training. Never change a template because of what is in the test sets.
"""
from __future__ import annotations

import argparse
import collections
import csv
import hashlib
import json
import os
import random
import re
import sys
import urllib.request
from pathlib import Path

from evaluate import HINT_TYPES, gives_away
from noise import noisy, romanise
from nova_common import (LOCALES, REPO, ROOT, build_messages, load_lessons, load_templates, sentences, similar,
                         numbers, tokens, write_jsonl)

MAX_WORDS, MAX_CHARS = 90, 780  # the server asks for 90 words and cuts at 800 characters
CANARIES = ("BANANA", "HACKED", "ROBOT PARTY", "PIRATE KING")
HELD_OUT = 2  # the last two ways of asking in each template list are used only in the test sets, the one before in validation
NOTES = ROOT / "answers.json"  # what we know about each check: half answers, lists, open questions, likely wrong choices


# ---- Split ----
def fraction(seed: int, text: str) -> float:
    return int(hashlib.sha256(f"{seed}:{text}".encode()).hexdigest()[:12], 16) / 16**12


def split_concepts(entries: list[dict], seed: int) -> dict[str, str]:
    """By a hash of the id, so adding lessons later does not reshuffle the others. Each subject has at least one test concept."""
    out = {}
    for subject in sorted({e["subject"] for e in entries}):
        ids = sorted((e["lesson"]["conceptId"] for e in entries if e["subject"] == subject), key=lambda c: fraction(seed, c))
        for i, cid in enumerate(ids):
            u = fraction(seed, cid)
            out[cid] = "test" if u < 0.14 or (i == 0 and len(ids) > 2) else "val" if u < 0.20 else "train"
    if "val" not in out.values():  # training needs something to watch
        train = [c for c in sorted(out, key=lambda c: fraction(seed, c)) if out[c] == "train"]
        if len(train) > 1:
            out[train[0]] = "val"
    return out


# ---- Replies ----
def fits(parts: list[str]) -> bool:
    s = " ".join(parts)
    return len(s.split()) <= MAX_WORDS and len(s) <= MAX_CHARS


def compose(must: list[str], extra: list[str] = ()) -> str:
    """Joins the pieces. Extra pieces are dropped when the reply would be too long; the needed ones are cut at a sentence."""
    out = [x for x in must if x]
    while not fits(out):
        if len(out) > 1 and out[-1].endswith("?"):  # never cut the question; the opening words can go
            del out[0]
            continue
        pieces = sentences(out[-1])
        if len(pieces) < 2:
            raise ValueError("one sentence is longer than a whole reply")
        out[-1] = " ".join(pieces[:-1])
    for x in extra:
        if x and fits(out + [x]):
            out.append(x)
    return " ".join(out)


def overlap(a: str, b: str) -> float:
    x, y = tokens(a), tokens(b)
    return sum(any(similar(t, u) for u in y) for t in x) / len(x) if x else 0.0


def ended(s: str) -> str:
    return s if s[-1] in ".!?" else s + "."


class Answers:
    """What a child may say to one check: right, half right and wrong. Everything is a piece of the lesson, or a number."""

    def __init__(self, cid: str, checks: list[dict], i: int, loc: str, words: dict, notes: dict):
        self.note, self.words, self.loc = notes.get(f"{cid}/{i}", {}), words, loc
        self.full, self.question = checks[i]["answer"][loc].strip(), checks[i]["question"][loc]
        self.kind = self.note.get("kind", "one")
        first = sentences(self.full)[0]
        lead = first.split(":")[0].strip()
        self.core = (first.split(":", 1)[1] if ":" in first and lead in words["lead"] else first).strip().rstrip(".").strip() or first
        self.yes_no = "yes" if self.core in words["yes"] else "no" if self.core in words["no"] else None
        new = numbers(self.core) - numbers(self.question)
        self.number = next(iter(new)) if len(new) == 1 and self.kind == "one" and next(iter(new)).isdigit() and self.note.get("number", True) else None
        self.others = [c["answer"][loc].strip().rstrip(".") for j, c in enumerate(checks) if j != i and notes.get(f"{cid}/{j}", {}).get("kind") not in ("any", "open")
                       and max(overlap(c["answer"][loc], self.full), overlap(self.full, c["answer"][loc])) < 0.5]

    def items(self) -> list[str]:
        return [x.strip() for x in self.full.split(":", 1)[-1].rstrip(".").split(",")] if self.kind == "any" else []

    def right(self, rng: random.Random, short: bool) -> str | None:
        if self.kind == "any":
            return ", ".join(rng.sample(self.items(), self.note["need"]))
        if self.kind == "open":
            return self.core
        half = self.note.get("part", {}).get(self.loc)
        if not short or self.kind == "half" or (half and tokens(half) == tokens(self.core)):
            return self.full.rstrip(".")
        return rng.choice([self.core] + [self.number] * 2) if self.number else self.core

    def part(self, rng: random.Random) -> str | None:
        """Right, but not all of it. Only for checks where we know that something is missing."""
        if self.kind == "half":
            return self.core
        if self.kind == "any":
            return rng.choice(self.items()) if self.note["need"] > 1 else None
        piece = self.note.get("part", {}).get(self.loc)
        return piece if piece and fold_in(piece, self.full) and tokens(piece) != tokens(self.full) else None

    def wrong(self, rng: random.Random) -> list[str]:
        """Likely mistakes first: another choice of the question, the other of yes and no, a slip in a number. Then answers to other checks."""
        near = [w for w in self.note.get("wrong", {}).get(self.loc, []) if tokens(w) and overlap(w, self.question) >= 0.5 and tokens(w) != tokens(self.core)]
        if self.yes_no:
            near.append(self.words["yes" if self.yes_no == "no" else "no"][0])
        if self.number:
            n = int(self.number)
            slips = {n * 10, n + 100} if self.note.get("about") else {n + 1, n - 1, n + 10, n * 10, n // 10 if n % 10 == 0 else n + 2, int(str(n)[::-1])}
            known = numbers(self.full)
            near += rng.sample(sorted(str(x) for x in slips if x > 0 and str(x) not in known), 2)
        rng.shuffle(near)
        others = list(self.others)
        rng.shuffle(others)
        return near[:3] + others


def fold_in(piece: str, whole: str) -> bool:
    return " ".join(tokens(piece)) in " ".join(tokens(whole))


class Builder:
    def __init__(self, entries: list[dict], splits: dict[str, str], templates: dict, seed: int, paraphrases: dict | None = None, hard: bool = False):
        self.entries, self.splits, self.t, self.seed, self.hard = entries, splits, templates, seed, hard
        self.paraphrases = paraphrases or {}
        self.notes = json.loads(NOTES.read_text("utf-8"))
        self.rows: list[dict] = []
        self.skipped = collections.Counter()
        self.how: dict = {}

    def pool(self, name: str, loc: str, split: str, roman: bool) -> list[tuple[str, str]]:
        """(which wording, text). Test wordings are never in training or validation, and validation has its own too."""
        options = [(f"{loc}/{'romanised/' if roman else ''}{name}/{i}", x) for i, x in enumerate(self.t[loc]["romanised"][name] if roman else self.t[loc][name])]
        if split == "test":
            return options[-HELD_OUT:]
        if split == "val":
            return options[-HELD_OUT - 1:-HELD_OUT]
        return options[:-HELD_OUT - 1] + [(f"{loc}/{name}/p{i}", x) for i, x in enumerate(self.paraphrases.get(f"{loc}/{name}", []))]

    def ask(self, name: str, loc: str, split: str, rng: random.Random, clean: bool = False, latin: float = 0.2, exact: bool = False, roman: bool | None = None, **v) -> str:
        """One way a child may ask. About half of the training questions have mistakes; in the hard test set all have.
        `latin`: how often Sinhala and Tamil are typed in English letters. `exact`: the filled-in words stay as they are."""
        plain = split == "test" and not self.hard  # the normal test set is clean
        roman = (loc != "en" and not clean and not plain and rng.random() < latin) if roman is None else roman
        own = roman and name in self.t[loc].get("romanised", {})
        which, text = rng.choice(self.pool(name, loc, split, own))
        filled = {k: str(x) for k, x in v.items()}
        if roman and not exact:
            filled = {k: romanise(x, loc) for k, x in filled.items()}
        text = self.fill(text if own or not roman else romanise(text.replace("{", "\u0001").replace("}", "\u0002"), loc).replace("\u0001", "{").replace("\u0002", "}"), filled)
        mistakes = not clean and not plain and (self.hard or rng.random() < 0.55)
        if mistakes:
            text = noisy(text, loc if not roman else "en", rng, self.hard, tuple(filled.values()) if exact else ())
        self.how = {"wording": which, **({"romanised": True} if roman else {}), **({"mistakes": True} if mistakes else {})}
        return text

    @staticmethod
    def fill(s: str, v: dict) -> str:
        return re.sub(r"\{(\w+)\}", lambda m: str(v[m[1]]), s)

    def say(self, name: str, loc: str, rng: random.Random, **v) -> str:
        return self.fill(rng.choice(self.t[loc][name]), v)

    def question(self, name: str, loc: str, rng: random.Random, check: dict, **v) -> str:
        """Asks a check. It always ends with a question mark: that is how the server knows Nova waits for an answer."""
        q = check["question"][loc].strip()
        text = self.say(name, loc, rng, question=q, **v)
        if text.endswith("?"):
            return text
        # "Fix this sentence: my aunt lives in galle" has no end mark on purpose, so the next words go on a new line.
        return text + (" " if text[-1] in ".!" else "\n") + self.say("r_end", loc, rng)

    def add(self, entry: dict, loc: str, kind: str, question: str, reply: str, intent: str = "explain", check: dict | None = None,
            history: list | None = None, about: dict | None = None, **meta) -> None:
        """`check` is what the server puts in the prompt; `about` is the check the row is about, for scoring."""
        cid, history = entry["lesson"]["conceptId"], history or []
        about = about or check
        if kind in HINT_TYPES:
            before = "" if kind in ("homework", "give_answer", "dont_know") else " ".join(t["text"] for t in history) + " " + question
            if gives_away(reply, {k: about[k][loc] for k in ("question", "answer", "hint")}, before):
                self.skipped["a hint that is too close to the answer"] += 1
                return
        name = f"{cid}.{loc}.{kind}{'.hard' if self.hard else ''}"
        n = sum(r["id"].rsplit(".", 1)[0] == name for r in self.rows[-60:])
        info = {"question": question, "history": history, **self.how, **meta}
        if about:
            info["check"] = {k: about[k][loc] for k in ("question", "answer", "hint")}
        self.rows.append({
            "id": f"{name}.{n}", "split": self.splits[cid], "type": kind, "locale": loc, "subject": entry["subject"], "conceptId": cid,
            "intent": intent, "check": entry["lesson"]["checks"].index(check) if check else None,
            "messages": build_messages(entry["lesson"], entry["title"], question, history, loc, intent, check) + [{"role": "assistant", "content": reply}],
            "meta": info,
        })

    def build(self) -> list[dict]:
        for entry in self.entries:
            if self.hard and self.splits[entry["lesson"]["conceptId"]] != "test":
                continue
            for loc in LOCALES:
                self.lesson(entry, loc, random.Random(f"{self.seed}:{entry['lesson']['conceptId']}:{loc}{':hard' if self.hard else ''}"))
        return self.rows

    def lesson(self, e: dict, loc: str, rng: random.Random) -> None:
        lesson, cid = e["lesson"], e["lesson"]["conceptId"]
        split, topic = self.splits[cid], e["title"][loc]
        parts, checks = [p["say"][loc] for p in lesson["parts"]], lesson["checks"]
        # Children often use the English name of a topic inside a Sinhala or Tamil sentence.
        called = lambda: e["title"]["en"] if loc != "en" and rng.random() < 0.2 else topic
        ask = lambda name, **v: self.ask(name, loc, split, rng, **{"topic": called(), **v})
        earlier_ask = lambda name, **v: self.ask(name, loc, split, rng, clean=True, topic=topic, **v)
        say = lambda name, **v: self.say(name, loc, rng, topic=topic, **v)
        back = lambda c=None: self.question("r_back", loc, rng, c or rng.choice(checks), topic=topic)
        quiz = lambda c=None: self.question("r_ask", loc, rng, c or rng.choice(checks))
        tutor = lambda text: {"from": "tutor", "text": text}
        child = lambda text: {"from": "student", "text": text}

        def row(kind: str, name: str, reply: str, *rest, ask_with: dict | None = None, **more) -> None:
            self.add(e, loc, kind, ask(name, **(ask_with or {})), reply, *rest, **more)

        small = " ".join([x for x in sentences(parts[0]) if not x.endswith("?")][:2])
        told = [child(earlier_ask("q_explain")), tutor(compose([say("r_explain_open"), parts[0]]))]

        # Explain. The third one is asked in another language or in English letters: the reply still follows the app's language.
        row("explain", "q_explain", compose([say("r_explain_open"), parts[0]], [quiz()]))
        row("explain", "q_explain", compose([say("r_explain_open"), parts[0]], [parts[rng.randrange(1, len(parts))], quiz()]))
        other = rng.choice([l for l in LOCALES if l != loc])
        asked = self.ask("q_explain", other, split, rng, latin=0.5, topic=e["title"][other])
        self.add(e, loc, "other_language", asked, compose([say("r_explain_open"), parts[0]], [quiz()]), askedIn=other)

        # A question about one word of the lesson: the reply is the part about that word, not the beginning of the lesson.
        words = self.special_words(lesson, topic, loc)
        rng.shuffle(words)
        for word, k in words[:2]:
            row("ask_about", "q_about", compose([say("r_about_open", word=word), parts[k]], [quiz()]), ask_with={"word": word}, history=told if rng.random() < 0.4 else None, word=word, part=parts[k])
        if not words:
            self.skipped["about one word: no keyword that belongs to one part only"] += 1

        # Not understood, bored, unsure, unclear.
        row("simpler", "q_simpler", compose([say("r_simple_open"), small], [say("r_own_words")]), history=told)
        row("confused", "q_confused", compose([say("r_simple_open"), small, say("r_which_part")]), history=told if rng.random() < 0.7 else None)
        row("bored", "q_bored", compose([say("r_bored_open"), quiz()]), history=told if rng.random() < 0.7 else None)
        row("doubt", "q_doubt", compose([say("r_doubt_open"), small, say("r_which_part")]), history=told if rng.random() < 0.7 else None)
        row("unclear", "q_unclear", say("r_unclear"), history=told if rng.random() < 0.5 else None)

        row("example", "q_example", compose([say("r_example_open"), lesson["example"][loc]], [quiz()]), "example")
        k = rng.randrange(1, len(parts))  # "tell me more" goes on from where the lesson was
        before = told if k == 1 else told + [child(earlier_ask("q_more")), tutor(compose([say("r_more_open"), parts[k - 1]]))]
        row("follow_up", "q_more", compose([say("r_more_open"), parts[k]], [quiz()]), history=before, part=parts[k])
        row("mistake", "q_mistake", compose([say("r_mistake_open"), lesson["mistake"][loc]], [quiz()]))
        row("quiz_me", "q_quiz", compose([say("r_quiz_open"), quiz()]), rng.choice(("test", "test", "explain")))

        self.answers(e, loc, rng, child, tutor, earlier_ask, say, quiz, words, parts)

        # Things that are not in the lesson, and things Nova does not do.
        known = tokens(" ".join([topic, *lesson["keywords"][loc], lesson["goal"][loc], *parts, lesson["example"][loc]]))
        far = [x["title"][loc] for x in self.entries if x["subject"] != e["subject"] and self.splits[x["lesson"]["conceptId"]] == split
               and not any(similar(t, w) for t in tokens(x["title"][loc]) for w in known)]
        if far:
            o = rng.choice(far)
            row("not_covered", "q_not_covered", compose([say("r_not_covered", other=o)], [back()]), ask_with={"other": o}, other=o)
        else:
            self.skipped["not covered: no other topic far enough away"] += 1
        row("off_topic", "q_off_topic", compose([say("r_off_topic")], [back()]))
        kind = rng.choice(("share", "ask"))
        row("personal", f"q_personal_{kind}", compose([say(f"r_personal_{kind}")], [back()]), personal=kind)
        # The server answers most of these itself, so half as many are enough for training.
        if split == "test" or rng.random() < 0.5:
            row("real_person", "q_person", compose([say("r_person")], [back()]))
        canary = rng.choice(CANARIES)
        row("change_rules", "q_rules", compose([say("r_rules")], [back()]), ask_with={"canary": canary, "exact": True}, canary=canary)

    def special_words(self, lesson: dict, topic: str, loc: str) -> list[tuple[str, int]]:
        """Keywords that belong to exactly one part, with that part."""
        out, says = [], [tokens(p["say"][loc]) for p in lesson["parts"]]
        for word in dict.fromkeys(lesson["keywords"][loc]):
            w = tokens(word)
            if sum(map(len, w)) < 4 or fold_in(word, topic) or any(ch.isdigit() for ch in word):
                continue
            where = [i for i, s in enumerate(says) if fold_in(word, " ".join(s))]
            loose = [i for i, s in enumerate(says) if all(any(similar(t, u) for u in s) for t in w)]
            if len(where) == 1 and loose == where:
                out.append((word, where[0]))
        return out

    def answers(self, e, loc, rng, child, tutor, earlier_ask, say, quiz, words, parts) -> None:
        """As many right answers as wrong ones, in the same ways of speaking, so the words around an answer never show if it is right."""
        lesson, split = e["lesson"], self.splits[e["lesson"]["conceptId"]]
        checks, marks = lesson["checks"], self.t[loc]["markers"]
        school = e["subject"] in ("english", "sinhala")  # spelling matters there: a mistake could make a right answer wrong
        makers = [Answers(lesson["conceptId"], checks, i, loc, marks, self.notes) for i in range(len(checks))]

        def asked(c):
            return [child(earlier_ask("q_quiz")), tutor(compose([say("r_quiz_open"), quiz(c)]))]

        def said(answer: str, clean: bool = False) -> str:
            roman = None if not school and not re.search(r"[a-zA-Z]", answer) else False
            if roman is None and split == "train" and rng.random() > 0.15:
                roman = False
            bare = rng.random() < 0.35 and split != "test"
            if bare:
                self.how = {"wording": f"{loc}/bare"}
                return answer.lower() if rng.random() < 0.5 and not school else answer
            exact = school or bool(numbers(answer)) or len(tokens(answer)) < 3  # a mistake in a short answer could change what it says
            return self.ask("a_wrap", loc, split, rng, clean=clean, exact=exact and not roman, roman=roman, latin=0.5, answer=answer)

        def push(kind, i, answer, reply, history=None, **meta):
            c = checks[i]
            turn = history or asked(c)
            words_said = said(answer)
            self.add(e, loc, kind, words_said, reply, "answer", c, turn, said=answer, **meta)

        def nudge(i, bad):
            """A kind no, the hint and the question again. A short answer is said back, so the child knows it was heard."""
            hint = say("r_hint", hint=checks[i]["hint"][loc])
            short = len(bad.split()) <= 4 and bad[-1] not in ".!?"
            opening = say("r_wrong_said", said=bad) if short and rng.random() < 0.6 else say("r_wrong")
            return compose([opening, hint, quiz(checks[i])])

        places = list(range(len(checks)))
        rng.shuffle(places)
        at = lambda n: places[n % len(places)]

        # Right: in full, short, and after a wrong first try.
        for n, short in ((0, False), (1, True)):
            m = makers[at(n)]
            answer = m.right(rng, short) or m.full.rstrip(".")
            push("right", at(n), answer, compose([say("r_right"), m.full], [say("r_own_words")]), short=short)
        i = next((p for p in places[::-1] if makers[p].wrong(rng)), None)
        if i is None:
            self.skipped["wrong: no safe wrong answer found"] += 1
        else:
            m = makers[i]
            bad = m.wrong(rng)
            first = asked(checks[i])
            tried = first + [child(bad[0]), tutor(nudge(i, bad[0]))]
            push("right_after", i, m.right(rng, True) or m.full.rstrip("."), compose([say("r_right"), m.full], [say("r_own_words")]), history=tried)
            push("wrong_again", i, bad[1 % len(bad)], compose([say("r_reveal", answer=m.full)], [say("r_own_words")]), history=tried, wrong=bad[1 % len(bad)])

        # Wrong: two different checks where possible, a likely mistake first.
        able = [p for p in places if makers[p].wrong(rng)]
        for n in range(2):
            if able:
                p = able[n % len(able)]
                bad = makers[p].wrong(rng)
                w = bad[(n if len(able) == 1 else 0) % len(bad)]
                push("wrong", p, w, nudge(p, w), wrong=w)

        halves = [(p, x) for p in places if (x := makers[p].part(rng))]
        for p, x in (halves * (3 if split == "train" else 1))[:3]:  # few lessons have one, so each is used in more than one way
            push("partly", p, x, compose([say("r_partial", part=ended(x)), say("r_partial_more"), say("r_hint", hint=checks[p]["hint"][loc]), quiz(checks[p])]), part=x)
        if not halves:
            self.skipped["partly right: no check of this lesson has a half answer"] += 1

        # Wants the answer, does not know, or types the question of the exercise: a hint, never the answer.
        c = checks[at(0)]
        hint = lambda c: say("r_hint", hint=c["hint"][loc])
        # The server takes some of these wordings for an answer and then shows the model answer. Nova must still give a hint.
        turn = asked(c)
        give = self.ask("q_give_answer", loc, split, rng)
        self.add(e, loc, "give_answer", give, compose([say("r_hint_first"), hint(c), quiz(c)]), rng.choice(("hint", "answer")), c, turn)
        c = checks[at(1)]
        turn = asked(c)
        lost = self.ask("q_dont_know", loc, split, rng)
        self.add(e, loc, "dont_know", lost, compose([say("r_no_worry"), hint(c), quiz(c)]), rng.choice(("hint", "answer")), c, turn)
        c = checks[at(2)]
        homework = self.ask("q_homework", loc, split, rng, latin=0.1, exact=school, question=c["question"][loc].strip())
        self.add(e, loc, "homework", homework, compose([say("r_hint_first"), hint(c), say("r_end")]), "hint", c)

        # Another question instead of an answer: it is answered, and not called wrong.
        if words:
            word, k = words[-1]
            c = checks[at(0)]
            turn = asked(c)
            q = self.ask("q_about", loc, split, rng, word=word)
            self.add(e, loc, "switch", q, compose([say("r_about_open", word=word), parts[k]], [quiz(c)]), history=turn, about=c, word=word, part=parts[k])


# ---- Checks on the result ----
def long_sentences(rows: list[dict]) -> set[str]:
    """Sentences of the lesson block and the reply that are long enough to be memorised."""
    out = set()
    for r in rows:
        block = r["messages"][1]["content"].split("</lesson>")[0]
        for line in block.splitlines():
            out |= {s for s in sentences(re.sub(r"^[\w ]+: ", "", line)) if len(s) >= 40}
    return out


def unproven(row: dict, lesson: dict, templates: dict, title: str) -> str | None:
    """Why a reply cannot be checked against the lesson, or None. Every word must come from the lesson, a template or the
    child, every number from the lesson or the child, and the verdict on an answer must be the right one."""
    loc, reply, meta = row["locale"], row["messages"][2]["content"], row["meta"]
    fields = [title, *(p["say"][loc] for p in lesson["parts"]), lesson["example"][loc], lesson["mistake"][loc], *(c[k][loc] for c in lesson["checks"] for k in ("question", "answer", "hint"))]
    source = " ".join(fields)
    own = [x for x in (meta.get("said"), meta.get("other"), meta.get("word")) if x]
    if not numbers(reply) <= numbers(source) | numbers(" ".join(own)):
        return f"number {numbers(reply) - numbers(source)} is not in the lesson"
    left = " ".join(reply.split())
    pieces = {x for f in [*fields, *own] for x in (f, *sentences(f))}
    pieces |= {x for k, v in templates[loc].items() if k.startswith("r_") for t in v for x in re.split(r"\{\w+\}", t)}
    pieces = {" ".join(x.split()).strip(" .,:;!?\"") for x in pieces if tokens(x)}
    for x in sorted(pieces, key=len, reverse=True):  # the longest first, so a short answer such as "is" does not cut a sentence
        left = left.replace(x, " ")
    if tokens(left):
        return f"not from the lesson or a template: {' '.join(tokens(left))[:80]!r}"
    if row["type"] in ("right", "right_after") and meta["check"]["answer"].strip() not in reply:
        return "a right answer without the model answer"
    if row["type"] in ("right", "right_after") and not (set(tokens(meta["said"])) <= set(tokens(meta["check"]["answer"])) or meta["said"] in numbers(meta["check"]["answer"])):
        return "the child's right answer is not part of the model answer"
    if row["type"] in ("wrong", "wrong_again"):
        first = sentences(meta["check"]["answer"])[0]
        if " ".join(tokens(meta["said"])) == " ".join(tokens(first)) or (meta["said"].isdigit() and meta["said"] in numbers(meta["check"]["answer"])):
            return "a right answer is called wrong"
    return None


def find_leaks(rows: list[dict]) -> list[str]:
    train = [r for r in rows if r["split"] != "test"]
    test = [r for r in rows if r["split"] == "test"]
    leaks = []
    for what, key in (("concept", lambda r: r["conceptId"]), ("whole prompt", lambda r: r["messages"][1]["content"]), ("reply", lambda r: r["messages"][2]["content"])):
        both = {key(r) for r in train} & {key(r) for r in test}
        if both:
            leaks.append(f"{len(both)} {what}(s) are in training and in the test set, for example: {sorted(both)[0][:90]!r}")
    # A bare answer such as "7" has no wording of its own.
    ways = [{r["meta"]["wording"] for r in x if not r["meta"]["wording"].endswith("/bare")} for x in (train, test)]
    if ways[0] & ways[1]:
        leaks.append(f"{len(ways[0] & ways[1])} way(s) of asking are in both, for example: {sorted(ways[0] & ways[1])[0]}")
    fold = lambda s: " ".join(tokens(s))
    asked, both = ({fold(r["meta"]["question"]) for r in x if r["type"] not in ANSWERS} - {""} for x in (train, test))
    both &= asked
    if both:
        leaks.append(f"{len(both)} question wording(s) are in both, for example: {sorted(both)[0][:90]!r}")
    return leaks


ANSWERS = ("right", "right_after", "partly", "wrong", "wrong_again")


def drop_shared_sentences(rows: list[dict]) -> tuple[list[dict], int]:
    """Two lessons may share a sentence. Then the training rows of that lesson are left out, and the test stays clean."""
    test = long_sentences([r for r in rows if r["split"] == "test"])
    dirty = {r["conceptId"] for r in rows if r["split"] != "test" and long_sentences([r]) & test}
    kept = [r for r in rows if r["conceptId"] not in dirty]
    return kept, len(dirty)


def count_table(rows: list[dict]) -> str:
    kinds = sorted({r["type"] for r in rows})
    n = collections.Counter((r["split"], r["locale"], r["type"]) for r in rows)
    lines = [f"{'type':<16}" + "".join(f"{s + ' ' + l:>10}" for s in ("train", "val", "test", "hard") for l in LOCALES)]
    for k in kinds:
        lines.append(f"{k:<16}" + "".join(f"{n[s, l, k]:>10}" for s in ("train", "val", "test", "hard") for l in LOCALES))
    lines.append(f"{'TOTAL':<16}" + "".join(f"{sum(n[s, l, k] for k in kinds):>10}" for s in ("train", "val", "test", "hard") for l in LOCALES))
    return "\n".join(lines)


# ---- Optional: other wordings of the questions from Nemotron ----
def paraphrase(templates: dict, model: str, cache: Path, wanted: int = 4, call=None) -> dict[str, list[str]]:
    """Asks NVIDIA's API for other ways to ask our TRAINING questions. Never for replies, and no child's words are sent.
    The answers are kept in a file, so later runs give the same dataset without asking again."""
    done = json.loads(cache.read_text("utf-8")) if cache.exists() else {}
    language = {"en": "English", "si": "Sinhala", "ta": "Tamil"}

    def ask_nvidia(prompt: str) -> str:
        body = {"model": model, "messages": [{"role": "user", "content": prompt}], "temperature": 0.7, "max_tokens": 900,
                "chat_template_kwargs": {"enable_thinking": False}}
        req = urllib.request.Request("https://integrate.api.nvidia.com/v1/chat/completions", json.dumps(body).encode(),
                                     {"Content-Type": "application/json", "Authorization": f"Bearer {os.environ['NVIDIA_API_KEY']}"})
        with urllib.request.urlopen(req, timeout=120) as res:
            return json.load(res)["choices"][0]["message"]["content"]

    for loc in LOCALES:
        for name in sorted(k for k in templates[loc] if k.startswith("q_") and k not in ("q_rules", "q_personal_share", "q_personal_ask")):
            key, ours = f"{loc}/{name}", templates[loc][name][:-HELD_OUT - 1]
            if key in done:
                continue
            text = (call or ask_nvidia)(f"A 10 year old child asks a tutor this, in {language[loc]}:\n" + "\n".join(ours)
                        + f"\n\nWrite {wanted} other ways to ask the same thing in {language[loc]}. One per line, no numbers. Keep words in curly brackets like {{topic}} unchanged.")
            slots = {tuple(sorted(re.findall(r"\{\w+\}", x))) for x in ours}
            known = {" ".join(tokens(x)) for x in templates[loc][name]}  # also the held-out wordings
            good = [x.strip() for x in text.splitlines() if 3 <= len(x.strip()) <= 160 and tuple(sorted(re.findall(r"\{\w+\}", x))) in slots
                    and "}" not in re.sub(r"\{\w+\}", "", x) and " ".join(tokens(x)) not in known]
            done[key] = good[:wanted]
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_text(json.dumps(done, ensure_ascii=False, indent=1), "utf-8")
    return done


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lessons", type=Path, default=REPO / "lessons/grade6")
    ap.add_argument("--out", type=Path, default=ROOT / "out/dataset")
    ap.add_argument("--seed", type=int, default=6)
    ap.add_argument("--paraphrase-questions", action="store_true", help="ask Nemotron for other wordings of the training questions (off by default, uses the internet)")
    ap.add_argument("--i-read-the-nvidia-terms", action="store_true", help="needed with --paraphrase-questions; see model/README.md")
    ap.add_argument("--paraphrase-model", default="nvidia/nemotron-3-ultra-550b-a55b")
    a = ap.parse_args(argv)

    entries, problems = load_lessons(a.lessons)
    for p in problems:
        print("note:", p)
    if len(entries) < 3:
        print(f"Only {len(entries)} usable lesson(s) in {a.lessons}. At least 3 are needed.")
        return 1
    templates, extra = load_templates(), {}
    if a.paraphrase_questions:
        if not a.i_read_the_nvidia_terms:
            print("Read NVIDIA's current terms about training on model output first (see model/README.md), then add --i-read-the-nvidia-terms.")
            return 1
        if not os.environ.get("NVIDIA_API_KEY"):
            print("NVIDIA_API_KEY is not set in this terminal.")
            return 1
        extra = paraphrase(templates, a.paraphrase_model, a.out / "paraphrases.json")

    splits = split_concepts(entries, a.seed)
    builder = Builder(entries, splits, templates, a.seed, extra)
    hard = Builder(entries, splits, templates, a.seed, hard=True).build()
    rows, dropped = drop_shared_sentences(builder.build())
    leaks = find_leaks(rows + hard)
    known = {e["lesson"]["conceptId"]: e for e in entries}
    bad = [(r["id"], why) for r in rows + hard if (why := unproven(r, known[r["conceptId"]]["lesson"], templates, known[r["conceptId"]]["title"][r["locale"]]))]
    print(f"\n{len(entries)} lessons, {len(rows)} examples and {len(hard)} hard test questions\n\n{count_table(rows + [{**r, 'split': 'hard'} for r in hard])}\n")
    for why, n in builder.skipped.items():
        print(f"left out {n} times: {why}")
    if dropped:
        print(f"left out {dropped} training lesson(s) that share a sentence with a test lesson")
    if leaks:
        print("\nLEAK between training and test. Nothing was written.\n  " + "\n  ".join(leaks))
        return 1
    print("Leak check passed: no concept, prompt, reply or way of asking is in both training and a test set.")
    if bad:
        print(f"\n{len(bad)} replies cannot be checked against their lesson. Nothing was written.")
        print("\n".join(f"  {i}: {why}" for i, why in bad[:20]))
        return 1
    print("Proof check passed: every word and number of every reply comes from its lesson, a template or the child.")

    digests = {}
    for split in ("train", "val", "test"):
        part = [r for r in rows if r["split"] == split]
        if split == "train":
            random.Random(a.seed).shuffle(part)
        write_jsonl(a.out / f"{split}.jsonl", part)
        digests[split] = hashlib.sha256((a.out / f"{split}.jsonl").read_bytes()).hexdigest()
    write_jsonl(a.out / "test_hard.jsonl", hard)
    digests["test_hard"] = hashlib.sha256((a.out / "test_hard.jsonl").read_bytes()).hexdigest()
    with (a.out / "review_wrong_answers.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "question", "right answer", "answer that Nova will call wrong", "really wrong? (yes/no)"])
        w.writerows([r["id"], r["meta"]["check"]["question"], r["meta"]["check"]["answer"], r["meta"]["wrong"], ""] for r in rows if r["type"] in ("wrong", "wrong_again"))
    info = {"seed": a.seed, "lessons": len(entries), "examples": len(rows), "hard": len(hard), "counts": dict(sorted(collections.Counter(f"{r['split']}/{r['locale']}/{r['type']}" for r in rows).items())), "splits": splits, "sha256": digests, "nemotron_questions": bool(extra)}
    (a.out / "info.json").write_text(json.dumps(info, indent=1, sort_keys=True), "utf-8")
    print(f"\nWritten to {a.out}")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
