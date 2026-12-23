"""Rebuild, evaluate and atomically replace the local model bundle."""

import json
from datetime import datetime, timezone

import joblib
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from .clean import clean
from .evaluate import evaluate
from .features import features, transformer
from .gather import ROOT

FILE = ROOT / "artifacts/nyra.joblib"


def train():
    data, stats = clean()
    x, y = zip(*data)
    a, b, c, d = train_test_split(x, y, test_size=0.2, stratify=y, random_state=42)
    q, r = np.percentile(list(map(len, a)), [25, 75])
    retained = [
        (t, v) for t, v in zip(a, c) if q - 1.5 * (r - q) <= len(t) <= r + 1.5 * (r - q)
    ]
    stats.update(outliers=len(a) - len(retained), train=len(retained), test=len(b))
    print(stats)
    a, c = zip(*retained)
    model = Pipeline(
        [
            ("features", transformer()),
            ("classify", LogisticRegression(C=5, max_iter=400, random_state=42)),
        ]
    )
    model.fit(features(a), c)
    metrics = evaluate(d, model.predict_proba(features(b))[:, 1])
    metrics.update(
        stats=stats,
        version=datetime.now(timezone.utc).isoformat(),
        dimensions=len(model[-1].coef_[0]),
    )
    FILE.parent.mkdir(exist_ok=True)
    tmp = FILE.with_suffix(".tmp")
    joblib.dump((model, metrics), tmp, compress=3)
    tmp.replace(FILE)
    FILE.with_suffix(".json").write_text(json.dumps(metrics))
    return model, metrics


def load():
    return joblib.load(FILE) if FILE.exists() else train()


if __name__ == "__main__":
    print({k: v for k, v in train()[1].items() if k != "roc"})
