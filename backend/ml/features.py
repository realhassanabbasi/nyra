"""Combine character TF-IDF, scaled shape features and one-hot word count."""

from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import OneHotEncoder, StandardScaler


def features(texts):
    rows = []
    for t in texts:
        p = t.lower().split()
        rows.append(
            [
                " ".join(p),
                len(t),
                len(p[0]),
                len(p[-1]),
                sum(c in "aeiou" for c in t.lower()),
                len(set(t.lower())),
                len(p),
            ]
        )
    return rows


def transformer():
    return ColumnTransformer(
        [
            (
                "ngrams",
                TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), min_df=2),
                0,
            ),
            ("scaled", StandardScaler(), [1, 2, 3, 4, 5]),
            ("words", OneHotEncoder(handle_unknown="ignore"), [6]),
        ]
    )
