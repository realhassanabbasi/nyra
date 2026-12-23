"""Build a small inference snapshot from our trusted local pipeline, without prompts."""

import json
from ml.model import load
from ml.gather import ROOT, CANDIDATE
import recognition as rules

model, stats = load()
blocks = model[0].named_transformers_
tf = blocks["ngrams"]
scaler = blocks["scaled"]
coefs = model[1].coef_[0]


def rounded(x):
    return round(float(x), 7)


data = {
    k: getattr(rules, k)
    for k in (
        "PATTERNS",
        "EXTRA",
        "CUES",
        "SHORT",
        "STOP",
        "TAIL",
        "ROMAN",
        "TOKEN",
        "WEIGHTS",
        "ALIASES",
    )
}
data.update(
    candidate=CANDIDATE.pattern,
    grams={
        g: [rounded(i), rounded(w)]
        for g, i, w in zip(tf.get_feature_names_out(), tf.idf_, coefs)
    },
    mean=scaler.mean_.tolist(),
    scale=scaler.scale_.tolist(),
    extra=coefs[len(tf.idf_) :].tolist(),
    bias=float(model[1].intercept_[0]),
    version=stats["version"],
)
(ROOT.parent / "frontend/components/detector.json").write_text(
    json.dumps(data, separators=(",", ":"))
)
