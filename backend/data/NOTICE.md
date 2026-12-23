# Source and modifications

The English training split of [Gretel's Synthetic PII Finance Multilingual](https://huggingface.co/datasets/gretelai/synthetic_pii_finance_multilingual) dataset is attributed to Gretel.ai and distributed under Apache License 2.0. See LICENSE in this directory. Source revision seen during preparation was 7b844d16738527a04264f50214cb426a4cea0897. The collector checks the SHA-256 of the parquet download.

NYRA extracts up to 4,800 examples per class in source order. A phrase is positive only for an exact name span. Candidates that partially overlap a labelled span or touch another entity type are excluded. All other candidates are negatives. Each JSONL row includes the phrase, binary label and source row number. The downloadable project includes only that derived subset. No user prompts are added. Absence of a label does not prove a phrase is harmless.
