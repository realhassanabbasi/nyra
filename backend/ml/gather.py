"""Extract labelled capitalized word groups from a pinned public synthetic dataset."""

import hashlib
import json
import re
import sys
import tempfile
import urllib.request
from pathlib import Path

from pydantic import BaseModel, Field, ValidationError

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw/names-v1.jsonl"
URL = "https://huggingface.co/datasets/gretelai/synthetic_pii_finance_multilingual/resolve/main/data/English_train-00000-of-00001.parquet"
DIGEST = "2858af81ec59d8528f81059facb099ac33e6b47caf2501da3eac113bccfee9c7"
CANDIDATE = re.compile(
    r"\b[A-Z][a-zA-Z'’-]{1,29}(?:[ \t]+[A-Z][a-zA-Z'’-]{1,29}){1,2}\b"
)


class Example(BaseModel):
    phrase: str = Field(min_length=3, max_length=100)
    person: bool
    document: int


def gather(path):
    import pyarrow.parquet as pq

    if hashlib.sha256(Path(path).read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Source changed. Verify the version before training.")
    table = pq.read_table(path, columns=["generated_text", "pii_spans"])
    RAW.parent.mkdir(parents=True, exist_ok=True)
    counts = [0, 0]
    invalid = 0
    with RAW.open("w", encoding="utf8") as file:
        for i, row in enumerate(table.to_pylist()):
            try:
                spans = json.loads(row["pii_spans"])
                for m in CANDIDATE.finditer(row["generated_text"]):
                    overlap = [
                        a
                        for a in spans
                        if a["start"] < m.end() and m.start() < a["end"]
                    ]
                    person = any(
                        a["label"] == "name"
                        and a["start"] == m.start()
                        and a["end"] == m.end()
                        for a in overlap
                    )
                    if overlap and not person or counts[person] >= 4800:
                        continue
                    ex = Example(phrase=m.group(), person=person, document=i)
                    file.write(ex.model_dump_json() + "\n")
                    counts[person] += 1
            except (ValidationError, ValueError, TypeError, KeyError):
                invalid += 1
                print("Rejected source row", i)
            if min(counts) == 4800:
                break
    print("valid class totals", counts, "invalid", invalid)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        gather(sys.argv[1])
    else:
        with tempfile.TemporaryDirectory() as temp:
            gather(urllib.request.urlretrieve(URL, temp + "/source.parquet")[0])
