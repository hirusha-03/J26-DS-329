"""Error analysis for the PP1 M3+Q Logistic Regression evidence-sufficiency
classifier. Analysis only -- reads existing files, trains nothing, changes no
label, writes a single output file (errors.csv) in this directory.

Step 1: average each question's PP1_LR predicted probability over the 10
repeats (from ../pp2_classifier/oof_predictions.csv, produced by tune.py),
apply the 0.5 cutoff, classify TP/FP/TN/FN against the expert label, and join
question/topic/passages/rationale context. Also records how many of the 10
individual repeat-level predictions were wrong for each query ("stability").

Step 2: prints error-rate breakdowns by topic, intended_type, qword, yes/no,
question length bucket, and has_number, each with group size (groups under 15
are shown but flagged as too small to conclude from).

Step 3 (reason, explanation, possible_label_issue) and Step 4 (pattern vs.
correct-prediction comparison) are done by hand after reading this script's
output -- see the chat report, not this script -- and are merged into
errors.csv afterwards. This script only lays the foundation columns for them
(empty placeholders) so the final CSV has one stable set of columns.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ADVISORY_DIR = HERE.parent.parent

FEATURES_CSV = ADVISORY_DIR / "outputs" / "features.csv"
LABELS_CSV = ADVISORY_DIR / "data" / "labels" / "labeling_sheet_labeled.csv"
QUERIES_MASTER_CSV = ADVISORY_DIR / "data" / "queries" / "queries_master.csv"
OOF_CSV = HERE / "oof_predictions.csv"

ERRORS_CSV = HERE / "errors.csv"

EXPECTED_COUNTS = {"TP": 86, "FP": 86, "TN": 179, "FN": 49}
COUNT_TOLERANCE = 10  # "very different" guard; generous since task only gives "about"


def load_oof_pp1lr():
    oof = pd.read_csv(OOF_CSV, dtype={"query_id": str})
    pp1 = oof[oof["model"] == "PP1_LR"].copy()
    assert len(pp1) == 4000, f"expected 4000 PP1_LR oof rows (400 queries x 10 repeats), got {len(pp1)}"
    return pp1


def aggregate_predictions(pp1_oof):
    rows = []
    for qid, g in pp1_oof.groupby("query_id"):
        assert g["y_true"].nunique() == 1, f"{qid}: inconsistent y_true across repeats"
        y_true = int(g["y_true"].iloc[0])
        mean_prob = float(g["y_score"].mean())
        pred = int(mean_prob >= 0.5)

        per_repeat_pred = (g["y_score"].values >= 0.5).astype(int)
        per_repeat_true = g["y_true"].values.astype(int)
        times_wrong = int((per_repeat_pred != per_repeat_true).sum())

        if pred == 1 and y_true == 1:
            outcome = "TP"
        elif pred == 1 and y_true == 0:
            outcome = "FP"
        elif pred == 0 and y_true == 0:
            outcome = "TN"
        else:
            outcome = "FN"

        rows.append(
            {
                "query_id": qid,
                "label": y_true,
                "mean_prob": mean_prob,
                "pred": pred,
                "outcome": outcome,
                "times_wrong_of_10": times_wrong,
            }
        )
    return pd.DataFrame(rows)


def check_counts(agg_df):
    counts = agg_df["outcome"].value_counts().to_dict()
    print("=== Step 1: confusion counts (query-level, averaged over 10 repeats) ===")
    ok = True
    for k in ["TP", "FP", "TN", "FN"]:
        got = counts.get(k, 0)
        expected = EXPECTED_COUNTS[k]
        diff = abs(got - expected)
        status = "OK" if diff <= COUNT_TOLERANCE else "FAR OFF"
        if diff > COUNT_TOLERANCE:
            ok = False
        print(f"  {k}: expected ~{expected}, got {got} (diff {diff}) [{status}]")
    print(f"  total: {sum(counts.values())}")
    return ok, counts


def join_context(agg_df):
    feat = pd.read_csv(FEATURES_CSV, dtype=str, keep_default_na=False)
    labels = pd.read_csv(LABELS_CSV, dtype=str, keep_default_na=False)
    meta = pd.read_csv(QUERIES_MASTER_CSV, dtype=str, keep_default_na=False)

    df = agg_df.merge(
        meta[["query_id", "sinhala_query", "topic", "intended_type", "type_reason", "expected_label"]],
        on="query_id", how="left",
    )
    df = df.merge(labels[["query_id", "passage_1", "passage_2", "passage_3"]], on="query_id", how="left")
    df = df.merge(
        feat[["query_id", "q_n_tokens", "has_number", "qword", "is_yes_no"]],
        on="query_id", how="left",
    )
    df["q_n_tokens"] = df["q_n_tokens"].astype(float)
    df["has_number"] = df["has_number"].astype(float)
    df["is_yes_no"] = df["is_yes_no"].astype(float)

    df.rename(columns={"type_reason": "label_rationale_note"}, inplace=True)

    # Placeholders filled in by hand after reading every FP/FN (Step 3), and
    # merged back in -- see errors.csv after the manual pass / chat report.
    df["reason"] = ""
    df["explanation"] = ""
    df["possible_label_issue"] = ""

    return df


def length_bucket(n_tokens):
    if pd.isna(n_tokens):
        return "unknown"
    if n_tokens <= 8:
        return "short (<=8)"
    if n_tokens <= 14:
        return "medium (9-14)"
    return "long (15+)"


def print_group_rates(df):
    print("\n=== Step 2: error rates by group (mistakes = FP+FN; group size always shown) ===")
    df = df.copy()
    df["is_mistake"] = df["outcome"].isin(["FP", "FN"])
    df["length_bucket"] = df["q_n_tokens"].apply(length_bucket)

    group_specs = [
        ("topic", "topic"),
        ("intended_type", "intended_type"),
        ("qword", "qword"),
        ("is_yes_no", "is_yes_no (1=yes/no question)"),
        ("length_bucket", "question length bucket (tokens)"),
        ("has_number", "has_number"),
    ]

    for col, label in group_specs:
        print(f"\n-- by {label} --")
        g = df.groupby(col, dropna=False).agg(
            n=("query_id", "size"),
            n_mistakes=("is_mistake", "sum"),
            n_fp=("outcome", lambda s: (s == "FP").sum()),
            n_fn=("outcome", lambda s: (s == "FN").sum()),
        )
        g["error_rate"] = (g["n_mistakes"] / g["n"]).round(3)
        g = g.sort_values("error_rate", ascending=False)
        for idx, row in g.iterrows():
            flag = "" if row["n"] >= 15 else "  <- group too small (n<15), no conclusions"
            print(f"  {idx!s:>20}: n={int(row['n']):3d}  mistakes={int(row['n_mistakes']):3d} "
                  f"(fp={int(row['n_fp'])},fn={int(row['n_fn'])})  error_rate={row['error_rate']}{flag}")


def main():
    print(f"Reading (read-only) from {ADVISORY_DIR} and {HERE} ...")
    pp1_oof = load_oof_pp1lr()
    agg = aggregate_predictions(pp1_oof)

    ok, counts = check_counts(agg)
    if not ok:
        print(
            "\nSTOPPING: confusion counts are far from the expected ~86/86/179/49. "
            "Not proceeding with the joined error table. Check that oof_predictions.csv "
            "still corresponds to the PP1 M3+Q LR model (e.g. was it regenerated, or did "
            "tune.py's PP1 reproduction step change?)."
        )
        return

    df = join_context(agg)
    df = df.sort_values(["outcome", "query_id"])
    df.to_csv(ERRORS_CSV, index=False, encoding="utf-8-sig")
    print(f"\nWrote {ERRORS_CSV} ({len(df)} rows; reason/explanation/possible_label_issue "
          f"columns are placeholders, to be filled in by hand after reading every FP/FN).")

    print_group_rates(df)

    n_fp = int((df["outcome"] == "FP").sum())
    n_fn = int((df["outcome"] == "FN").sum())
    print(f"\n{n_fp} FP + {n_fn} FN = {n_fp + n_fn} mistakes to read by hand, in batches of 20.")


if __name__ == "__main__":
    main()
