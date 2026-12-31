"""Makes clean questions look like the ones children really type or say. Standard library only, no internet.

Three things happen to a child's words: typing mistakes, speech-to-text mistakes, and Sinhala or Tamil typed on an English
keyboard. Numbers, [removed] and words in capitals are never changed. HARD kinds are used only in the hard test set.
"""
from __future__ import annotations

import random
import re

# ---- English typing and speech ----
SMS = {"please": "pls", "you": "u", "are": "r", "what": "wat", "because": "cuz", "don't": "dont", "can't": "cant", "i'm": "im", "the": "da", "this": "dis",
       "understand": "undastand", "answer": "anser", "example": "exampel", "question": "qestion", "explain": "explane", "know": "no", "right": "rite", "write": "rite"}
HEARD = {"two": "to", "for": "four", "know": "no", "right": "write", "write": "right", "their": "there", "there": "their", "one": "won", "eight": "ate", "whole": "hole",
         "sum": "some", "sun": "son", "weather": "whether", "would": "wood", "sea": "see", "hear": "here", "by": "buy", "piece": "peace"}
KEYS = {"a": "s", "e": "r", "i": "o", "o": "p", "t": "y", "n": "m", "s": "d", "r": "t", "h": "j", "l": "k", "d": "f", "c": "v", "u": "i", "m": "n", "p": "o", "g": "h"}
FILL = {"en": ["um", "uh", "so", "ok so", "hey"], "si": ["ම්ම්", "අනේ", "ඉතින්", "හරි"], "ta": ["ம்ம்", "அப்புறம்", "சரி", "ஐயோ"]}
FILL_HARD = {"en": ["like", "er", "nova"], "si": ["ආ", "නෝවා"], "ta": ["ஆ", "நோவா"]}

# ---- Letters that children and speech recognition mix up ----
MIXED = {
    "si": [("ණ", "න"), ("න", "ණ"), ("ළ", "ල"), ("ල", "ළ"), ("ෂ", "ශ"), ("ශ", "ස"), ("ඛ", "ක"), ("ධ", "ද"), ("භ", "බ"), ("ඨ", "ට"), ("ී", "ි"), ("ූ", "ු"), ("ේ", "ෙ"), ("ෝ", "ො"), ("ඳ", "ද"), ("ඟ", "ග"), ("\u200d", "")],
    "ta": [("ண", "ன"), ("ன", "ந"), ("ள", "ல"), ("ழ", "ள"), ("ற", "ர"), ("ர", "ற"), ("ீ", "ி"), ("ூ", "ு"), ("ே", "ெ"), ("ோ", "ொ"), ("க்க", "க"), ("த்த", "த"), ("ச்ச", "ச"), ("ப்ப", "ப")],
}

# ---- English letters for Sinhala and Tamil ----
SI_V = {"අ": "a", "ආ": "aa", "ඇ": "a", "ඈ": "ae", "ඉ": "i", "ඊ": "ee", "උ": "u", "ඌ": "oo", "ඍ": "ru", "එ": "e", "ඒ": "e", "ඓ": "ai", "ඔ": "o", "ඕ": "o", "ඖ": "au"}
SI_S = {"ා": "aa", "ැ": "a", "ෑ": "ae", "ි": "i", "ී": "ee", "ු": "u", "ූ": "oo", "ෘ": "ru", "ෙ": "e", "ේ": "e", "ෛ": "ai", "ො": "o", "ෝ": "o", "ෞ": "au"}
SI_C = {"ක": "k", "ඛ": "k", "ග": "g", "ඝ": "g", "ඞ": "n", "ඟ": "ng", "ච": "ch", "ඡ": "ch", "ජ": "j", "ඣ": "j", "ඤ": "gn", "ඥ": "gn", "ට": "t", "ඨ": "t", "ඩ": "d", "ඪ": "d", "ණ": "n", "ඬ": "nd",
        "ත": "th", "ථ": "th", "ද": "d", "ධ": "d", "න": "n", "ඳ": "nd", "ප": "p", "ඵ": "p", "බ": "b", "භ": "b", "ම": "m", "ඹ": "mb", "ය": "y", "ර": "r", "ල": "l", "ව": "w", "ශ": "sh", "ෂ": "sh", "ස": "s", "හ": "h", "ළ": "l", "ෆ": "f"}
TA_V = {"அ": "a", "ஆ": "aa", "இ": "i", "ஈ": "ee", "உ": "u", "ஊ": "oo", "எ": "e", "ஏ": "e", "ஐ": "ai", "ஒ": "o", "ஓ": "o", "ஔ": "au"}
TA_S = {"ா": "aa", "ி": "i", "ீ": "ee", "ு": "u", "ூ": "oo", "ெ": "e", "ே": "e", "ை": "ai", "ொ": "o", "ோ": "o", "ௌ": "au"}
TA_C = {"க": "k", "ங": "n", "ச": "s", "ஞ": "gn", "ட": "d", "ண": "n", "த": "th", "ந": "n", "ப": "p", "ம": "m", "ய": "y", "ர": "r", "ல": "l", "வ": "v", "ழ": "zh", "ள": "l", "ற": "r", "ன": "n", "ஜ": "j", "ஷ": "sh", "ஸ": "s", "ஹ": "h"}


def romanise(s: str, loc: str) -> str:
    """Sinhala or Tamil in English letters, the simple way children write it. Other letters stay."""
    if loc not in ("si", "ta"):
        return s
    vowels, signs, cons, stop = (SI_V, SI_S, SI_C, "්") if loc == "si" else (TA_V, TA_S, TA_C, "்")
    s = s.replace("\u200d", "").replace("\u200c", "")
    if loc == "ta":
        s = s.replace("ற்ற", "ட்ட")  # said like "tt"
    out, i = [], 0
    while i < len(s):
        c, after = s[i], s[i + 1:i + 2]
        if c in cons:
            sound = cons[c]
            if loc == "ta":
                before, double = s[i - 1:i], after == stop and s[i + 2:i + 3] == c
                hard = double or (s[i - 1:i] == stop and s[i - 2:i - 1] == c)
                if c == "க" and not hard and i and (before in cons or before in signs or before in vowels or s[i - 2:i] == "ங்"):
                    sound = "g"
                elif c == "ப" and s[i - 2:i] == "ம்":
                    sound = "b"
                elif c == "ட" and hard:
                    sound = "t"
                elif c == "ச" and hard:
                    sound = "ch"
            if after == stop:
                out.append(sound)
                i += 2
            elif after and after in signs:
                out.append(sound + signs[after])
                i += 2
            else:
                out.append(sound + "a")
                i += 1
            continue
        out.append(vowels.get(c, {"ං": "n", "ඃ": "h", "ஃ": "h"}.get(c, c)))
        i += 1
    return "".join(out)


# ---- Mistakes ----
def _editable(w: str) -> bool:
    return not re.search(r"[\d\[\]{}]", w) and not (len(w) > 2 and w.isupper())


def _one(words: list[str], rng: random.Random, ok) -> int | None:
    places = [i for i, w in enumerate(words) if _editable(w) and ok(w)]
    return rng.choice(places) if places else None


def typing(words, loc, rng):
    """One letter missing, doubled or in the wrong order."""
    i = _one(words, rng, lambda w: len(w) >= 4 and w.isascii() and w.isalpha())
    if i is None:
        return spelling(words, loc, rng)
    w, k = words[i], rng.randrange(1, len(words[i]) - 1)
    words[i] = rng.choice((w[:k] + w[k + 1:], w[:k] + w[k] + w[k:], w[:k] + w[k + 1] + w[k] + w[k + 2:]))
    return words


def spelling(words, loc, rng):
    """A letter that sounds the same."""
    if loc not in MIXED:
        return words
    found = [(i, a, b) for i, w in enumerate(words) if _editable(w) for a, b in MIXED[loc] if a in w]
    if found:
        i, a, b = rng.choice(found)
        words[i] = words[i].replace(a, b, 1)
    return words


def short_forms(words, loc, rng):
    return [SMS.get(w.lower(), w) if _editable(w) else w for w in words]


def spoken(words, loc, rng):
    """What a microphone gives: a filler or a word said twice, sometimes a word that sounds the same."""
    if loc == "en" and rng.random() < 0.5:
        i = _one(words, rng, lambda w: w.lower() in HEARD)
        if i is not None:
            words[i] = HEARD[words[i].lower()]
    return [rng.choice(FILL[loc])] + words if rng.random() < 0.6 or not _editable(words[0]) else words[:1] + words


def hard_keys(words, loc, rng):
    """The key next to the right one, or no vowels."""
    i = _one(words, rng, lambda w: len(w) >= 4 and w.isascii() and w.isalpha())
    if i is None:
        return spelling(spelling(words, loc, rng), loc, rng)
    w = words[i]
    k = rng.randrange(1, len(w))
    words[i] = w[:k] + KEYS.get(w[k].lower(), w[k]) + w[k + 1:] if rng.random() < 0.5 else w[0] + re.sub("[aeiou]", "", w[1:])
    return words


def hard_spaces(words, loc, rng):
    """Two words written as one."""
    places = [i for i in range(len(words) - 1) if _editable(words[i]) and _editable(words[i + 1])]
    if places:
        i = rng.choice(places)
        words[i:i + 2] = [words[i] + words[i + 1]]
    return words


def hard_spoken(words, loc, rng):
    k = rng.randrange(len(words) + 1)
    return words[:k] + [rng.choice(FILL_HARD[loc])] + words[k:]


NORMAL = (typing, typing, spelling, short_forms, spoken)
HARD = (hard_keys, hard_spaces, hard_spoken)


def noisy(s: str, loc: str, rng: random.Random, hard: bool = False, keep: tuple = ()) -> str:
    """A child's version of `s`. Pieces in `keep` (an answer, a word that matters) stay exactly as they are."""
    whole, held = s, []
    for x in sorted({k for k in keep if k}, key=len, reverse=True):
        if x in s:
            s = s.replace(x, f"[{len(held)}]", 1)  # brackets are never edited
            held.append(x)
    marks = rng.random()
    if marks < 0.8:  # no capitals and no marks, as in a chat or from a microphone
        s = re.sub(r"[.,!?;:\"]+(?=\s|$)|\"", "", s)
        s = " ".join(w.lower() if _editable(w) else w for w in s.split())
    words = s.split()
    if words:
        kinds = [rng.choice(HARD), rng.choice(NORMAL)] if hard else [rng.choice(NORMAL)] + ([rng.choice(NORMAL)] if rng.random() < 0.3 else [])
        for change in kinds:
            words = change(words, loc, rng)
    s = " ".join(words)
    if not re.search(r"\w", s):  # nothing but marks, such as "?"
        return whole
    return re.sub(r"\[(\d+)\]", lambda m: held[int(m[1])], s) if held else s
