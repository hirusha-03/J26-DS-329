"""Nested-CV hyperparameter tuning for the PP1 evidence-sufficiency classifier.

Reuses the exact PP1 data/splits (outputs/features.csv, the 400 labels,
outputs/results/fold_assignments.csv) and mirrors the preprocessing/pipeline
logic documented in src/train_eval.py (read as reference only -- that module
is never imported or executed by this script).

Step 1 reproduces the PP1 M3+Q Logistic Regression on the 50 saved splits and
checks it against the recorded PP1 means before doing anything else.

Step 2 runs nested CV (outer = the same 50 saved splits, inner = 5-fold
StratifiedKFold(seed=42) on the outer-training part only) to tune:
  - Logistic Regression (C x l1_ratio grid -- see NOTE below)
  - SVM (linear + RBF, C x gamma grid)
  - Random Forest (randomized search)
  - XGBoost (randomized search, scale_pos_weight recomputed from each fold's
    own training labels)
and also reports an "Auto" row that, per outer split, picks whichever tuned
family had the best inner-CV balanced accuracy.

NOTE on Logistic Regression syntax: the installed scikit-learn (1.9.1) has
deprecated the `penalty` argument (removal scheduled for 1.10) in favor of
`l1_ratio` alone: l1_ratio=0 <-> l2, l1_ratio=1 <-> l1, 0<l1_ratio<1 <-> elastic
net, all with solver="saga". Verified empirically (no warnings) before writing
this grid; see conversation / README note.

Outputs (this directory only):
  results.csv          -- fold-level metrics, every model, all 50 splits
  oof_predictions.csv  -- fold-level predictions, every model, all 50 splits
  best_params.csv       -- per-split chosen hyperparameters for each tuned family

Safety: before running repeats 1-9, this script times repeat 0 (5 splits) and
extrapolates. If the projected total exceeds 2 hours it stops and writes
nothing.
"""

import json
import sys
import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import loguniform, randint, uniform
from scipy.stats import t as t_dist

from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    balanced_accuracy_score,
    f1_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import GridSearchCV, RandomizedSearchCV, StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC
from xgboost import XGBClassifier

warnings.filterwarnings("ignore", category=ConvergenceWarning)
warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=UserWarning)

SEED = 42
N_REPEATS_FULL = 10
N_SPLITS = 5
TIME_BUDGET_SECONDS = 2 * 60 * 60

HERE = Path(__file__).resolve().parent
ADVISORY_DIR = HERE.parent.parent

FEATURES_CSV = ADVISORY_DIR / "outputs" / "features.csv"
LABELS_CSV = ADVISORY_DIR / "data" / "labels" / "labeling_sheet_labeled.csv"
QUERIES_MASTER_CSV = ADVISORY_DIR / "data" / "queries" / "queries_master.csv"
FEATURE_BLOCKS_JSON = ADVISORY_DIR / "outputs" / "feature_blocks.json"
FOLD_ASSIGNMENTS_CSV = ADVISORY_DIR / "outputs" / "results" / "fold_assignments.csv"

RESULTS_CSV = HERE / "results.csv"
OOF_CSV = HERE / "oof_predictions.csv"
BEST_PARAMS_CSV = HERE / "best_params.csv"

CATEGORICAL_COLS = ["qword"]

PP1_EXPECTED = {"balanced_accuracy": 0.660, "macro_f1": 0.648, "roc_auc": 0.740}
PP1_TOLERANCE = 0.002

N_TRAIN = 320
N_TEST = 80


# --------------------------------------------------------------------------
# Data loading (mirrors src/train_eval.py load_data(); read-only reference,
# that module is not imported)
# --------------------------------------------------------------------------
def load_data():
    feat = pd.read_csv(FEATURES_CSV, dtype=str, keep_default_na=False)
    labels = pd.read_csv(LABELS_CSV, dtype=str, keep_default_na=False)
    meta = pd.read_csv(QUERIES_MASTER_CSV, dtype=str, keep_default_na=False)

    df = feat.merge(labels[["query_id", "label"]], on="query_id", how="inner")
    df = df.merge(meta[["query_id", "topic", "intended_type"]], on="query_id", how="inner")

    assert len(df) == 400, f"expected 400 rows after join, got {len(df)}"

    df["label"] = df["label"].astype(int)
    counts = df["label"].value_counts()
    assert counts.get(1, 0) == 135 and counts.get(0, 0) == 265, (
        f"expected 135 ones / 265 zeros, got {counts.to_dict()}"
    )

    feature_cols = [c for c in feat.columns if c != "query_id"]
    for c in feature_cols:
        if c not in CATEGORICAL_COLS:
            df[c] = df[c].astype(float)

    return df


def load_m3q_cols():
    with open(FEATURE_BLOCKS_JSON, "r", encoding="utf-8") as f:
        blocks = json.load(f)
    return blocks["M3+Q"]


def load_outer_splits(df):
    """Rebuild the 50 saved (train_idx, test_idx) splits from fold_assignments.csv."""
    fold_df = pd.read_csv(FOLD_ASSIGNMENTS_CSV, dtype={"query_id": str})
    assert len(fold_df) == 4000, f"expected 4000 rows (50 splits x 80), got {len(fold_df)}"
    splits = []
    for (repeat, fold), group in fold_df.groupby(["repeat", "fold"], sort=True):
        test_ids = set(group["query_id"])
        test_idx = df.index[df["query_id"].isin(test_ids)].to_numpy()
        train_idx = df.index[~df["query_id"].isin(test_ids)].to_numpy()
        assert len(test_idx) == 80 and len(train_idx) == 320, (
            f"repeat={repeat} fold={fold}: train={len(train_idx)} test={len(test_idx)}"
        )
        splits.append((int(repeat), int(fold), train_idx, test_idx))
    assert len(splits) == 50
    return splits


# --------------------------------------------------------------------------
# Preprocessing (mirrors src/train_eval.py build_preprocessor(); read-only
# reference, that module is not imported)
# --------------------------------------------------------------------------
def build_preprocessor(cols, scale):
    numeric_cols = [c for c in cols if c not in CATEGORICAL_COLS]
    cat_cols = [c for c in cols if c in CATEGORICAL_COLS]
    transformers = []
    if numeric_cols:
        transformers.append(
            ("num", StandardScaler() if scale else "passthrough", numeric_cols)
        )
    if cat_cols:
        transformers.append(
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), cat_cols)
        )
    return ColumnTransformer(transformers)


def make_pp1_lr_pipeline(cols):
    """Exact PP1 M3+Q LR pipeline, per src/train_eval.py make_lr_pipeline()."""
    pre = build_preprocessor(cols, scale=True)
    clf = LogisticRegression(penalty="l2", C=1.0, class_weight="balanced", max_iter=5000)
    return Pipeline([("pre", pre), ("clf", clf)])


# --------------------------------------------------------------------------
# Metrics
# --------------------------------------------------------------------------
def compute_metrics(y_true, y_score, y_pred):
    out = {}
    out["balanced_accuracy"] = balanced_accuracy_score(y_true, y_pred)
    out["macro_f1"] = f1_score(y_true, y_pred, average="macro", zero_division=0)
    try:
        out["roc_auc"] = roc_auc_score(y_true, y_score)
    except ValueError:
        out["roc_auc"] = np.nan
    try:
        out["pr_auc"] = average_precision_score(y_true, y_score)
    except ValueError:
        out["pr_auc"] = np.nan
    out["recall_sufficient"] = recall_score(y_true, y_pred, pos_label=1, zero_division=0)
    out["recall_insufficient"] = recall_score(y_true, y_pred, pos_label=0, zero_division=0)
    return out


def corrected_resampled_ttest(diffs, n_train=N_TRAIN, n_test=N_TEST):
    """Nadeau-Bengio corrected resampled t-test; mirrors train_eval.py's version."""
    n = len(diffs)
    mean_diff = float(diffs.mean())
    var = float(diffs.var(ddof=1))
    corrected_var = var * (1.0 / n + n_test / n_train)
    se = np.sqrt(corrected_var)
    dof = n - 1
    if se == 0:
        t_stat = 0.0 if mean_diff == 0 else np.inf * np.sign(mean_diff)
        p = 0.0 if mean_diff != 0 else 1.0
    else:
        t_stat = mean_diff / se
        p = 2 * (1 - t_dist.cdf(abs(t_stat), dof))
    return mean_diff, p


# --------------------------------------------------------------------------
# XGBoost wrapper: recompute scale_pos_weight from each fold's own y at fit
# time, so it is always derived from the training part only (inner-fold,
# outer-fold, or final refit), never leaked from elsewhere.
# --------------------------------------------------------------------------
class AutoSPWXGBClassifier(XGBClassifier):
    def fit(self, X, y, **kwargs):
        y_arr = np.asarray(y)
        n_pos = int((y_arr == 1).sum())
        n_neg = int((y_arr == 0).sum())
        self.scale_pos_weight = (n_neg / n_pos) if n_pos > 0 else 1.0
        return super().fit(X, y, **kwargs)


# --------------------------------------------------------------------------
# Tuned pipelines + search spaces
# --------------------------------------------------------------------------
LR_C_GRID = [0.001, 0.01, 0.1, 1.0, 10.0, 100.0]
LR_L1_RATIO_GRID = [0.0, 0.3, 0.5, 0.7, 1.0]  # 0=L2, 1=L1, between=elastic-net

SVM_C_GRID = [0.001, 0.01, 0.1, 1.0, 10.0, 100.0]
SVM_GAMMA_GRID = ["scale", "auto", 0.001, 0.01, 0.1, 1.0]


def make_lr_tuned_pipeline(cols):
    pre = build_preprocessor(cols, scale=True)
    clf = LogisticRegression(solver="saga", class_weight="balanced", max_iter=5000, random_state=SEED)
    return Pipeline([("pre", pre), ("clf", clf)])


def lr_param_grid():
    return {"clf__C": LR_C_GRID, "clf__l1_ratio": LR_L1_RATIO_GRID}


def make_svm_pipeline(cols):
    pre = build_preprocessor(cols, scale=True)
    clf = SVC(class_weight="balanced", probability=False, random_state=SEED)
    return Pipeline([("pre", pre), ("clf", clf)])


def svm_param_grid():
    return [
        {"clf__kernel": ["linear"], "clf__C": SVM_C_GRID},
        {"clf__kernel": ["rbf"], "clf__C": SVM_C_GRID, "clf__gamma": SVM_GAMMA_GRID},
    ]


def make_rf_pipeline(cols):
    pre = build_preprocessor(cols, scale=False)
    clf = RandomForestClassifier(random_state=SEED, n_jobs=1)
    return Pipeline([("pre", pre), ("clf", clf)])


def rf_param_dist():
    return {
        "clf__n_estimators": [100, 200, 300, 400, 500],
        "clf__max_depth": [3, 5, 8, 12, 16, None],
        "clf__min_samples_leaf": randint(1, 15),
        "clf__max_features": ["sqrt", "log2", 0.3, 0.5, 0.7, None],
        "clf__class_weight": ["balanced", "balanced_subsample"],
    }


def make_xgb_pipeline(cols):
    pre = build_preprocessor(cols, scale=False)
    clf = AutoSPWXGBClassifier(random_state=SEED, eval_metric="logloss", n_jobs=1)
    return Pipeline([("pre", pre), ("clf", clf)])


def xgb_param_dist():
    return {
        "clf__n_estimators": randint(100, 500),
        "clf__max_depth": randint(2, 8),
        "clf__learning_rate": loguniform(0.01, 0.3),
        "clf__min_child_weight": randint(1, 10),
        "clf__subsample": uniform(0.5, 0.5),
        "clf__colsample_bytree": uniform(0.5, 0.5),
        "clf__reg_lambda": loguniform(0.1, 10.0),
    }


N_RANDOM_ITER = 30

FAMILIES = ["Tuned_LR", "SVM", "RF", "XGB"]


# --------------------------------------------------------------------------
# One outer split
# --------------------------------------------------------------------------
def run_outer_split(df, cols, repeat, fold, train_idx, test_idx, split_index):
    train_df = df.loc[train_idx]
    test_df = df.loc[test_idx]
    y_train = train_df["label"].values
    y_test = test_df["label"].values
    test_qids = test_df["query_id"].values

    inner_cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)

    results_rows = []
    oof_rows = []
    best_params_rows = []
    inner_scores = {}

    # --- Tuned LR ---
    search = GridSearchCV(
        make_lr_tuned_pipeline(cols), lr_param_grid(),
        scoring="balanced_accuracy", cv=inner_cv, refit=True, n_jobs=1,
    )
    search.fit(train_df[cols], y_train)
    proba = search.best_estimator_.predict_proba(test_df[cols])[:, 1]
    pred = (proba >= 0.5).astype(int)
    inner_scores["Tuned_LR"] = float(search.best_score_)
    best_params_rows.append(("Tuned_LR", float(search.best_score_), search.best_params_))
    _record(results_rows, oof_rows, "Tuned_LR", repeat, fold, y_test, proba, pred, test_qids)

    # --- SVM ---
    search = GridSearchCV(
        make_svm_pipeline(cols), svm_param_grid(),
        scoring="balanced_accuracy", cv=inner_cv, refit=True, n_jobs=1,
    )
    search.fit(train_df[cols], y_train)
    score = search.best_estimator_.decision_function(test_df[cols])
    pred = search.best_estimator_.predict(test_df[cols])
    inner_scores["SVM"] = float(search.best_score_)
    best_params_rows.append(("SVM", float(search.best_score_), search.best_params_))
    _record(results_rows, oof_rows, "SVM", repeat, fold, y_test, score, pred, test_qids)

    # --- Random Forest ---
    search = RandomizedSearchCV(
        make_rf_pipeline(cols), rf_param_dist(), n_iter=N_RANDOM_ITER,
        scoring="balanced_accuracy", cv=inner_cv, refit=True, n_jobs=1,
        random_state=SEED + split_index,
    )
    search.fit(train_df[cols], y_train)
    proba = search.best_estimator_.predict_proba(test_df[cols])[:, 1]
    pred = (proba >= 0.5).astype(int)
    inner_scores["RF"] = float(search.best_score_)
    best_params_rows.append(("RF", float(search.best_score_), search.best_params_))
    _record(results_rows, oof_rows, "RF", repeat, fold, y_test, proba, pred, test_qids)

    # --- XGBoost ---
    search = RandomizedSearchCV(
        make_xgb_pipeline(cols), xgb_param_dist(), n_iter=N_RANDOM_ITER,
        scoring="balanced_accuracy", cv=inner_cv, refit=True, n_jobs=1,
        random_state=SEED + split_index,
    )
    search.fit(train_df[cols], y_train)
    proba = search.best_estimator_.predict_proba(test_df[cols])[:, 1]
    pred = (proba >= 0.5).astype(int)
    inner_scores["XGB"] = float(search.best_score_)
    best_params_rows.append(("XGB", float(search.best_score_), search.best_params_))
    _record(results_rows, oof_rows, "XGB", repeat, fold, y_test, proba, pred, test_qids)

    # --- Auto-selected: whichever family had the best inner score this split ---
    auto_family = max(inner_scores, key=inner_scores.get)
    auto_result_row = next(r for r in results_rows if r["model"] == auto_family)
    auto_result_row = dict(auto_result_row)
    auto_result_row["model"] = "Auto"
    results_rows.append(auto_result_row)

    for r in oof_rows:
        if r["model"] == auto_family:
            auto_r = dict(r)
            auto_r["model"] = "Auto"
            oof_rows.append(auto_r)

    best_params_out = []
    for family, inner_score, params in best_params_rows:
        best_params_out.append(
            {
                "repeat": repeat,
                "fold": fold,
                "model_family": family,
                "inner_best_balanced_accuracy": inner_score,
                "best_params_json": json.dumps(params, default=str),
                "is_auto_selected": family == auto_family,
            }
        )

    return results_rows, oof_rows, best_params_out


def _record(results_rows, oof_rows, model, repeat, fold, y_test, score, pred, qids):
    m = compute_metrics(y_test, score, pred)
    m.update({"repeat": repeat, "fold": fold, "model": model})
    results_rows.append(m)
    for qid, yt, sc, yp in zip(qids, y_test, score, pred):
        oof_rows.append(
            {
                "repeat": repeat,
                "fold": fold,
                "query_id": qid,
                "model": model,
                "y_true": int(yt),
                "y_score": float(sc),
                "y_pred": int(yp),
            }
        )


# --------------------------------------------------------------------------
# Step 1: reproduce PP1 M3+Q LR on the 50 saved splits
# --------------------------------------------------------------------------
def reproduce_pp1(df, cols, splits):
    rows = []
    for repeat, fold, train_idx, test_idx in splits:
        train_df = df.loc[train_idx]
        test_df = df.loc[test_idx]
        y_train = train_df["label"].values
        y_test = test_df["label"].values

        pipe = make_pp1_lr_pipeline(cols)
        pipe.fit(train_df[cols], y_train)
        proba = pipe.predict_proba(test_df[cols])[:, 1]
        pred = (proba >= 0.5).astype(int)

        m = compute_metrics(y_test, proba, pred)
        m.update({"repeat": repeat, "fold": fold, "model": "PP1_LR"})
        rows.append(m)

        for qid, yt, pr, yp in zip(test_df["query_id"], y_test, proba, pred):
            yield ("oof", {"repeat": repeat, "fold": fold, "query_id": qid, "model": "PP1_LR",
                            "y_true": int(yt), "y_score": float(pr), "y_pred": int(yp)})
    for r in rows:
        yield ("result", r)


def check_pp1(pp1_results_df):
    means = {
        "balanced_accuracy": pp1_results_df["balanced_accuracy"].mean(),
        "macro_f1": pp1_results_df["macro_f1"].mean(),
        "roc_auc": pp1_results_df["roc_auc"].mean(),
    }
    print("\n=== Step 1: PP1 reproduction check (M3+Q LR, 50 saved splits) ===")
    ok = True
    for metric, expected in PP1_EXPECTED.items():
        got = means[metric]
        diff = abs(got - expected)
        status = "OK" if diff <= PP1_TOLERANCE else "FAIL"
        if diff > PP1_TOLERANCE:
            ok = False
        print(f"  {metric}: expected {expected:.3f}, got {got:.4f}, diff {diff:.4f} [{status}]")
    return ok, means


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def main():
    print(f"Reading data and splits from {ADVISORY_DIR} (read-only)...")
    df = load_data()
    cols = load_m3q_cols()
    splits = load_outer_splits(df)
    print(f"Loaded {len(df)} labeled queries, {len(cols)} M3+Q features, {len(splits)} saved splits.")

    pp1_results_rows = []
    pp1_oof_rows = []
    for kind, item in reproduce_pp1(df, cols, splits):
        if kind == "oof":
            pp1_oof_rows.append(item)
        else:
            pp1_results_rows.append(item)
    pp1_results_df = pd.DataFrame(pp1_results_rows)

    ok, means = check_pp1(pp1_results_df)
    if not ok:
        print(
            "\nSTOPPING: PP1 reproduction differs from the expected means by more than "
            f"{PP1_TOLERANCE}. Not proceeding to nested tuning. Possible causes: feature "
            "set/column mismatch, a different scikit-learn version than the one used to "
            "produce outputs/results/results_cv.csv, or a change in outputs/features.csv "
            "or the labels/fold assignments since PP1 was run."
        )
        sys.exit(1)
    print("PP1 reproduction within tolerance -- proceeding to nested tuning.\n")

    # --- Step 2: nested tuning, repeat 0 first (timing test) ---
    repeat0_splits = [s for s in splits if s[0] == 0]
    assert len(repeat0_splits) == N_SPLITS

    all_results_rows = list(pp1_results_rows)
    all_oof_rows = list(pp1_oof_rows)
    all_best_params_rows = []

    print(f"=== Step 2: nested tuning -- timing test on repeat 0 ({len(repeat0_splits)} splits) ===")
    t0 = time.time()
    for repeat, fold, train_idx, test_idx in repeat0_splits:
        split_index = repeat * N_SPLITS + fold
        print(f"  repeat={repeat} fold={fold} (split {split_index + 1}/50)...", flush=True)
        res_rows, oof_rows, bp_rows = run_outer_split(df, cols, repeat, fold, train_idx, test_idx, split_index)
        all_results_rows.extend(res_rows)
        all_oof_rows.extend(oof_rows)
        all_best_params_rows.extend(bp_rows)
    elapsed_repeat0 = time.time() - t0
    projected_total = elapsed_repeat0 * N_REPEATS_FULL

    print(f"\n  Repeat 0 ({N_SPLITS} splits) took {elapsed_repeat0:.1f}s.")
    print(f"  Projected total for {N_REPEATS_FULL} repeats (50 splits): "
          f"{projected_total:.1f}s = {projected_total / 60:.1f} min")

    if projected_total > TIME_BUDGET_SECONDS:
        print(
            f"\nSTOPPING: projected total runtime ({projected_total / 60:.1f} min) exceeds the "
            f"2-hour budget ({TIME_BUDGET_SECONDS / 60:.0f} min). Not running repeats 1-9. "
            "No results.csv / oof_predictions.csv / best_params.csv were written."
        )
        sys.exit(1)

    print(f"  Within budget -- continuing with repeats 1-{N_REPEATS_FULL - 1}.\n")

    remaining_splits = [s for s in splits if s[0] != 0]
    for repeat, fold, train_idx, test_idx in remaining_splits:
        split_index = repeat * N_SPLITS + fold
        print(f"  repeat={repeat} fold={fold} (split {split_index + 1}/50)...", flush=True)
        res_rows, oof_rows, bp_rows = run_outer_split(df, cols, repeat, fold, train_idx, test_idx, split_index)
        all_results_rows.extend(res_rows)
        all_oof_rows.extend(oof_rows)
        all_best_params_rows.extend(bp_rows)

    total_elapsed = time.time() - t0
    print(f"\nAll 50 splits x {1 + len(FAMILIES)} models done in {total_elapsed:.1f}s "
          f"({total_elapsed / 60:.1f} min).")

    results_df = pd.DataFrame(all_results_rows)
    oof_df = pd.DataFrame(all_oof_rows)
    best_params_df = pd.DataFrame(all_best_params_rows)

    results_df.to_csv(RESULTS_CSV, index=False, encoding="utf-8-sig")
    oof_df.to_csv(OOF_CSV, index=False, encoding="utf-8-sig")
    best_params_df.to_csv(BEST_PARAMS_CSV, index=False, encoding="utf-8-sig")
    print(f"\nWrote {RESULTS_CSV}")
    print(f"Wrote {OOF_CSV}")
    print(f"Wrote {BEST_PARAMS_CSV}")

    # --- Step 3: report ---
    print_report(results_df, best_params_df)


# --------------------------------------------------------------------------
# Step 3: report
# --------------------------------------------------------------------------
REPORT_MODELS = ["PP1_LR", "Tuned_LR", "SVM", "RF", "XGB", "Auto"]
REPORT_METRICS = ["balanced_accuracy", "macro_f1", "roc_auc", "pr_auc", "recall_sufficient", "recall_insufficient"]


def print_report(results_df, best_params_df):
    print("\n=== Step 3: summary table (mean +/- std over 50 splits) ===")
    g = results_df.groupby("model")
    mean = g[REPORT_METRICS].mean()
    std = g[REPORT_METRICS].std()
    summary = mean.loc[REPORT_MODELS].round(4).astype(str) + " +/- " + std.loc[REPORT_MODELS].round(4).astype(str)
    print(summary.to_string())

    print("\n=== Comparisons vs PP1_LR (Nadeau-Bengio corrected resampled t-test) ===")
    pp1 = results_df[results_df.model == "PP1_LR"].sort_values(["repeat", "fold"])
    for model in ["Tuned_LR", "SVM", "RF", "XGB", "Auto"]:
        other = results_df[results_df.model == model].sort_values(["repeat", "fold"])
        for metric in ["balanced_accuracy", "roc_auc"]:
            diffs = other[metric].values - pp1[metric].values
            mean_diff, p = corrected_resampled_ttest(diffs)
            sig = "significant (p<0.05)" if p < 0.05 else "not significant"
            print(f"  {model} - PP1_LR, {metric}: mean_delta={mean_diff:+.4f}, p={p:.4f} [{sig}]")

    print("\n=== Most-often-selected hyperparameters per tuned family ===")
    for family in FAMILIES:
        sub = best_params_df[best_params_df.model_family == family]
        counts = sub["best_params_json"].value_counts()
        top = counts.index[0]
        top_n = counts.iloc[0]
        print(f"  {family}: most common setting chosen in {top_n}/50 splits:")
        print(f"    {top}")
        n_distinct = sub["best_params_json"].nunique()
        print(f"    ({n_distinct} distinct settings chosen across 50 splits -> "
              f"{'stable' if n_distinct <= 5 else 'unstable'})")

    print("\n=== Did tuning help? ===")
    pp1_bal_acc = results_df[results_df.model == "PP1_LR"]["balanced_accuracy"].mean()
    pp1_roc_auc = results_df[results_df.model == "PP1_LR"]["roc_auc"].mean()
    for model in ["Tuned_LR", "SVM", "RF", "XGB", "Auto"]:
        bal_acc = results_df[results_df.model == model]["balanced_accuracy"].mean()
        roc_auc = results_df[results_df.model == model]["roc_auc"].mean()
        verdict = "improved" if (bal_acc > pp1_bal_acc and roc_auc > pp1_roc_auc) else "did not clearly improve on"
        print(f"  {model}: balanced_accuracy {bal_acc:.4f} vs PP1 {pp1_bal_acc:.4f}, "
              f"roc_auc {roc_auc:.4f} vs PP1 {pp1_roc_auc:.4f} -> {verdict} PP1_LR")


if __name__ == "__main__":
    main()
