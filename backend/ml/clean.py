"""Validate, normalize, deduplicate and discard conflicting labels."""

from pydantic import ValidationError

from .gather import RAW, Example


def clean():
    rows = {}
    bad = total = 0
    for line in RAW.read_text(encoding="utf8").splitlines():
        total += 1
        try:
            r = Example.model_validate_json(line)
            key = " ".join(r.phrase.lower().split())
            if not key:
                raise ValueError()
            rows.setdefault(key, set()).add(int(r.person))
        except (ValidationError, ValueError):
            bad += 1
            print("Missing or invalid row", total)
    data = [(k, next(iter(v))) for k, v in rows.items() if len(v) == 1]
    return data, dict(
        raw=total,
        missing_or_invalid=bad,
        duplicates_or_conflicts=total - bad - len(data),
        unique=len(data),
    )
