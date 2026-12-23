"""Transient spans only. Nothing in this module writes to disk or MongoDB."""

import re
from typing import Literal

from recognition import PATTERNS, EXTRA, ALIASES, WEIGHTS, STOP, context_hits
from ml.features import features
from ml.gather import CANDIDATE
from pydantic import BaseModel, Field

Profile = Literal["General", "Student", "Teacher", "Engineer", "Custom"]


class Prompt(BaseModel):
    text: str = Field(min_length=1, max_length=8000)
    profile: Profile = "General"
    manual: list[str] = Field(default_factory=list, max_length=50)
    locations: bool = True
    names: bool = True
    style: Literal["realistic", "placeholder"] = "realistic"


class Span(BaseModel):
    kind: str
    original: str
    alias: str
    confidence: float | None = None


class Review(BaseModel):
    parts: list[str | Span]
    revised: str
    risk: int
    original_safety: int
    revised_safety: int
    count: int
    version: str


SAMPLES = [
    "Draft an email to Amina Khan at amina@example.com. Thank Amina Khan for the invoice.",
    "Ali Raza ko Lahore mein call karo. CNIC 00000-0000000-0 hai.",
    "Please remove API key: demo_fake_credential and contact Hira Shah.",
]


def alias(k, n, style):
    if style == "placeholder":
        return f"[{k.upper().replace(' ', '_')}_{n}]"
    choices = ALIASES
    if n <= len(choices.get(k, [])):
        return choices[k][n - 1]
    return {
        "Email": f"contact{n}@example.org",
        "CNIC": f"00000-{n:07}-0",
        "Phone": f"+1 202 555 01{n:02}",
        "Address": f"House {n}, Street 4, Example Colony",
        "Date of birth": f"{n % 28 + 1:02d}/01/1990",
        "Student ID": f"DEMO-{n:04}",
        "Custom": f"[Detail {n}]",
        "Card": f"[CARD-{n}]",
        "Secret": f"[SECRET-{n}]",
        "Account": f"[ACCOUNT-{n}]",
    }.get(k, f"[{k} {n}]")


def detect(model, version, p):
    s = p.text
    hits = []

    def add(a, b, k, score=None):
        if b > a:
            hits.append((a, b, k, score))

    for v in sorted(set(p.manual), key=len, reverse=True):
        if v.strip():
            for m in re.finditer(re.escape(v), s, re.I):
                add(*m.span(), "Custom")

    def enabled(k):
        return (p.names or k != "Name") and (p.locations or k != "Location")

    patterns = PATTERNS + ([EXTRA[p.profile]] if p.profile in EXTRA else [])
    for kind, pattern in patterns:
        if enabled(kind):
            for m in re.finditer(pattern, s, re.I):
                add(*m.span(m.lastindex or 0), kind)
    for a, b, kind in context_hits(s):
        if enabled(kind):
            add(a, b, kind)
    candidates = list(CANDIDATE.finditer(s)) if p.names else []
    if candidates:
        scores = model.predict_proba(features([m.group() for m in candidates]))[:, 1]
        for m, score in zip(candidates, scores):
            if score >= 0.5 and not any(w.lower() in STOP for w in m[0].split()):
                if any(
                    a < m.end() and b > m.start() and (a, b) != m.span()
                    for a, b, _, _ in hits
                ):
                    continue
                add(*m.span(), "Name", round(float(score), 4))
    # Repeat confirmed names consistently even when their local context changes.
    places = {(a, b) for a, b, k, _ in hits if k == "Location"}
    hits = [h for h in hits if h[2] != "Name" or h[:2] not in places]
    entities = dict.fromkeys(
        (s[a:b], k) for a, b, k, _ in hits if k in ("Name", "Location", "Organization")
    )
    for name, kind in entities:
        forms = [name]
        if kind == "Name" and len(name.split()[0]) > 2:
            forms.append(name.split()[0])
        for value in forms:
            for m in re.finditer(r"\b" + re.escape(value) + r"\b", s, re.I):
                add(*m.span(), kind)
    # Combine intervals so marking only part of an email cannot expose its suffix.
    merged = []
    for a, b, k, score in sorted(hits, key=lambda h: (h[0], -h[1])):
        if merged and a < merged[-1][1]:
            x, y, old, old_score = merged[-1]
            if a == x and b == y and old == k and score is not None:
                merged[-1] = (x, y, k, score)
            elif b > y:
                merged[-1] = (x, b, "Custom", None)
        else:
            merged.append((a, b, k, score))
    hits = merged
    parts = []
    pos = 0
    lookup = {}
    counts = {}
    original_words = set(re.findall(r"\w+", s.casefold()))
    risk = 0
    for a, b, k, score in hits:
        key = k, s[a:b].casefold()
        if key not in lookup:
            n = counts.get(k, 0) + 1
            while alias(k, n, p.style).casefold() in s.casefold() or (
                k == "Name"
                and p.style == "realistic"
                and n <= len(ALIASES[k])
                and original_words.intersection(alias(k, n, p.style).casefold().split())
            ):
                n += 1
            lookup[key] = alias(k, n, p.style)
            counts[k] = n
            risk += WEIGHTS.get(k, 20)
        if a > pos:
            parts.append(s[pos:a])
        parts.append(Span(kind=k, original=s[a:b], alias=lookup[key], confidence=score))
        pos = b
    if pos < len(s):
        parts.append(s[pos:])
    revised = "".join(x if isinstance(x, str) else x.alias for x in parts)
    # A value left in plain text still costs points, even if another occurrence was masked.
    unmasked = " ".join(x if isinstance(x, str) else " " for x in parts).casefold()
    residual = sum(
        WEIGHTS.get(k, 20)
        for k, value in lookup
        if re.search(r"(?<!\w)" + re.escape(value) + r"(?!\w)", unmasked)
    )
    return Review(
        parts=parts,
        revised=revised,
        risk=min(100, risk),
        original_safety=max(0, 100 - risk),
        revised_safety=max(0, 100 - residual),
        count=len(hits),
        version=version,
    )
