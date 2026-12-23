"""Evaluate the classifier on untouched held-out phrases."""

from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)


def evaluate(y, score):
    pred = score >= 0.5
    x, t, _ = roc_curve(y, score)
    return dict(
        accuracy=accuracy_score(y, pred),
        precision=precision_score(y, pred, zero_division=0),
        recall=recall_score(y, pred, zero_division=0),
        f1=f1_score(y, pred, zero_division=0),
        matrix=confusion_matrix(y, pred).tolist(),
        roc=list(map(list, zip(x.tolist(), t.tolist()))),
        auc=roc_auc_score(y, score),
    )
