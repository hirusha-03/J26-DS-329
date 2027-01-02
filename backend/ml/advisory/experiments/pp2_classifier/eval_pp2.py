"""PP2 evaluation for the evidence-sufficiency classifier.

Step 1 (gate): reproduces PP1 (balanced accuracy 0.660, ROC-AUC 0.740,
tolerance 0.002) on the same 50 saved splits before anything else runs.

Step 2: decomposes the PP1 Logistic Regression's prediction for every
out-of-fold row into per-feature contributions (coefficient x standardized
value), and compares FN against TP.

Step 4: evaluates PP1 | PP1+A | PP1+B | PP1+C | PP1+A+B+C | Auto-selected
on the same 50 saved splits, same PP1 LR (C=1, L2, class_weight=balanced),
same 0.5 cutoff -- this comparison was decided in advance and is run once.
Also runs leave-one-topic-out for PP1 and PP1+A+B+C.

Step 5: prints the full report (see module end / chat report for the
write-up); writes results_features.csv and oof_features.csv.

Mirrors preprocessing logic from src/train_eval.py and src/features.py
(read as reference only; neither is imported/executed -- importing
src/features.py transitively crashes on the missing data/raw PDF, an
unrelated pre-existing gap in the live repo, confirmed with the user).
"""

import json
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import t as t_dist

from sklearn.compose import ColumnTransformer
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    balanced_accuracy_score,
    f1_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

warnings.filterwarnings("ignore", category=ConvergenceWarning)
warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=UserWarning)

SEED = 42
N_TRAIN = 320
N_TEST = 80

HERE = Path(__file__).resolve().parent
ADVISORY_DIR = HERE.parent.parent

FEATURES_CSV = ADVISORY_DIR / "outputs" / "features.csv"
LABELS_CSV = ADVISORY_DIR / "data" / "labels" / "labeling_sheet_labeled.csv"
QUERIES_MASTER_CSV = ADVISORY_DIR / "data" / "queries" / "queries_master.csv"
FEATURE_BLOCKS_JSON = ADVISORY_DIR / "outputs" / "feature_blocks.json"
FOLD_ASSIGNMENTS_CSV = ADVISORY_DIR / "outputs" / "results" / "fold_assignments.csv"
RETRIEVAL_SCORES_CSV = ADVISORY_DIR / "outputs" / "retrieval_scores.csv"

FEATURES_PP2_CSV = HERE / "features_pp2.csv"
SCORES_PP2_NPZ = HERE / "scores_pp2.npz"
RESULTS_FEATURES_CSV = HERE / "results_features.csv"
OOF_FEATURES_CSV = HERE / "oof_features.csv"

CATEGORICAL_COLS = ["qword"]

PP1_EXPECTED = {"balanced_accuracy": 0.660, "roc_auc": 0.740}
PP1_TOLERANCE = 0.002

A_COLS = ["title_top1", "title_max", "title_gap"]
B_STATIC_COLS = ["q_margin"]          # rel_top1 / rel_max are computed fresh per fold
B_FOLD_COLS = ["rel_top1", "rel_max"]
C_COLS = ["unit_needed", "unit_missing"]

FEATURE_SET_EXTRAS = {
    "PP1": [],
    "PP1+A": A_COLS,
    "PP1+B": B_STATIC_COLS + B_FOLD_COLS,
    "PP1+C": C_COLS,
    "PP1+A+B+C": A_COLS + B_STATIC_COLS + B_FOLD_COLS + C_COLS,
}
TUNED_SET_NAMES = ["PP1", "PP1+A", "PP1+B", "PP1+C", "PP1+A+B+C"]
REPORT_METRICS = ["balanced_accuracy", "macro_f1", "roc_auc", "pr_auc", "recall_sufficient", "recall_insufficient"]


# --------------------------------------------------------------------------
# Data loading
# --------------------------------------------------------------------------
def load_data():
    feat = pd.read_csv(FEATURES_CSV, dtype=str, keep_default_na=False)
    labels = pd.read_csv(LABELS_CSV, dtype=str, keep_default_na=False)
    meta = pd.read_csv(QUERIES_MASTER_CSV, dtype=str, keep_default_na=False)
    pp2 = pd.read_csv(FEATURES_PP2_CSV, dtype=str, keep_default_na=False)

    df = feat.merge(labels[["query_id", "label"]], on="query_id", how="inner")
    df = df.merge(meta[["query_id", "topic"]], on="query_id", how="inner")
    df = df.merge(pp2, on="query_id", how="inner")
    assert len(df) == 400, f"expected 400 rows after join, got {len(df)}"

    df["label"] = df["label"].astype(int)
    with open(FEATURE_BLOCKS_JSON, "r", encoding="utf-8") as f:
        m3q_cols = json.load(f)["M3+Q"]

    numeric_cols = [c for c in m3q_cols if c not in CATEGORICAL_COLS] + A_COLS + B_STATIC_COLS + C_COLS
    for c in numeric_cols:
        df[c] = df[c].astype(float)

    npz = np.load(SCORES_PP2_NPZ)
    S = npz["S"].astype("float64")
    chunk_ids = list(npz["chunk_ids"])
    chunk_id_to_col = {cid: i for i, cid in enumerate(chunk_ids)}

    scores_df = pd.read_csv(RETRIEVAL_SCORES_CSV, dtype=str, keep_default_na=False).set_index("query_id")
    col_idx_by_qid = {}
    for qid in df["query_id"]:
        row = scores_df.loc[qid]
        col_idx_by_qid[qid] = tuple(chunk_id_to_col[row[f"rank{r}_chunk_id"]] for r in (1, 2, 3))

    row_idx_by_qid = {qid: i for i, qid in enumerate(df["query_id"])}
    # sanity: npz query order must match df's query order for the row index mapping to be valid
    assert list(npz["query_ids"]) == list(df["query_id"]), "scores_pp2.npz query order mismatch"

    return df, m3q_cols, S, row_idx_by_qid, col_idx_by_qid


def load_outer_splits(df):
    fold_df = pd.read_csv(FOLD_ASSIGNMENTS_CSV, dtype={"query_id": str})
    assert len(fold_df) == 4000
    splits = []
    for (repeat, fold), group in fold_df.groupby(["repeat", "fold"], sort=True):
        test_ids = set(group["query_id"])
        test_idx = df.index[df["query_id"].isin(test_ids)].to_numpy()
        train_idx = df.index[~df["query_id"].isin(test_ids)].to_numpy()
        assert len(test_idx) == 80 and len(train_idx) == 320
        splits.append((int(repeat), int(fold), train_idx, test_idx))
    assert len(splits) == 50
    return splits


# --------------------------------------------------------------------------
# Block B: fold-aware relative score, with leave-one-out for training rows
# --------------------------------------------------------------------------
def compute_rel_features(S, col_idx_by_qid, row_idx_by_qid, train_qids, eval_qids):
    train_rows = np.array([row_idx_by_qid[q] for q in train_qids])
    n = len(train_rows)
    sub = S[train_rows, :]
    col_sum = sub.sum(axis=0)
    col_sumsq = (sub ** 2).sum(axis=0)
    train_qid_set = set(train_qids)

    out = {}
    for q in eval_qids:
        r = row_idx_by_qid[q]
        rels = []
        for c in col_idx_by_qid[q]:
            s_val = S[r, c]
            if q in train_qid_set:
                mean = (col_sum[c] - s_val) / (n - 1)
                var = (col_sumsq[c] - s_val ** 2) / (n - 1) - mean ** 2
            else:
                mean = col_sum[c] / n
                var = col_sumsq[c] / n - mean ** 2
            std = max(var, 1e-12) ** 0.5
            rels.append((s_val - mean) / std)
        out[q] = {"rel_top1": rels[0], "rel_max": max(rels)}
    return out


def attach_rel_features(df, S, row_idx_by_qid, col_idx_by_qid, train_qids, eval_qids):
    rel = compute_rel_features(S, col_idx_by_qid, row_idx_by_qid, train_qids, eval_qids)
    rel_df = pd.DataFrame(rel).T.reset_index().rename(columns={"index": "query_id"})
    eval_rows = df[df["query_id"].isin(eval_qids)].drop(columns=["rel_top1", "rel_max"], errors="ignore")
    return eval_rows.merge(rel_df, on="query_id", how="left")


# --------------------------------------------------------------------------
# Pipeline (PP1 preprocessing + LR; mirrors src/train_eval.py, read-only reference)
# --------------------------------------------------------------------------
def build_preprocessor(cols):
    numeric_cols = [c for c in cols if c not in CATEGORICAL_COLS]
    cat_cols = [c for c in cols if c in CATEGORICAL_COLS]
    transformers = [("num", StandardScaler(), numeric_cols)]
    if cat_cols:
        transformers.append(("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), cat_cols))
    return ColumnTransformer(transformers)


def make_pp1_lr_pipeline(cols):
    pre = build_preprocessor(cols)
    clf = LogisticRegression(penalty="l2", C=1.0, class_weight="balanced", max_iter=5000)
    return Pipeline([("pre", pre), ("clf", clf)])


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
    n = len(diffs)
    mean_diff = float(diffs.mean())
    var = float(diffs.var(ddof=1))
    corrected_var = var * (1.0 / n + n_test / n_train)
    se = np.sqrt(corrected_var)
    dof = n - 1
    if se == 0:
        p = 0.0 if mean_diff != 0 else 1.0
    else:
        t_stat = mean_diff / se
        p = 2 * (1 - t_dist.cdf(abs(t_stat), dof))
    return mean_diff, p


# --------------------------------------------------------------------------
# Step 1 (gate): reproduce PP1
# --------------------------------------------------------------------------
def step1_reproduce_pp1(df, m3q_cols, splits):
    rows = []
    for repeat, fold, train_idx, test_idx in splits:
        train_df, test_df = df.loc[train_idx], df.loc[test_idx]
        pipe = make_pp1_lr_pipeline(m3q_cols)
        pipe.fit(train_df[m3q_cols], train_df["label"].values)
        proba = pipe.predict_proba(test_df[m3q_cols])[:, 1]
        pred = (proba >= 0.5).astype(int)
        m = compute_metrics(test_df["label"].values, proba, pred)
        m.update({"repeat": repeat, "fold": fold})
        rows.append(m)
    res = pd.DataFrame(rows)
    means = {k: res[k].mean() for k in PP1_EXPECTED}
    print("=== Step 1: PP1 reproduction check (50 saved splits) ===")
    ok = True
    for k, expected in PP1_EXPECTED.items():
        diff = abs(means[k] - expected)
        status = "OK" if diff <= PP1_TOLERANCE else "FAIL"
        ok = ok and diff <= PP1_TOLERANCE
        print(f"  {k}: expected {expected:.3f}, got {means[k]:.4f}, diff {diff:.4f} [{status}]")
    return ok, res


# --------------------------------------------------------------------------
# Step 2: per-feature contribution decomposition, FN vs TP
# --------------------------------------------------------------------------
def step2_fn_diagnostic(df, m3q_cols, splits):
    print("\n=== Step 2: why are FN pushed down? (coefficient x standardized value, PP1 LR) ===")
    contrib_rows = []
    outcome_rows = []

    for repeat, fold, train_idx, test_idx in splits:
        train_df, test_df = df.loc[train_idx], df.loc[test_idx]
        pipe = make_pp1_lr_pipeline(m3q_cols)
        pipe.fit(train_df[m3q_cols], train_df["label"].values)

        pre = pipe.named_steps["pre"]
        clf = pipe.named_steps["clf"]
        feat_names = list(pre.get_feature_names_out())
        coefs = clf.coef_.ravel()

        X_std = pre.transform(test_df[m3q_cols])
        contrib = X_std * coefs  # (n_test, n_features), broadcast
        proba = clf.predict_proba(X_std)[:, 1]
        pred = (proba >= 0.5).astype(int)

        for i, qid in enumerate(test_df["query_id"].values):
            y_true = int(test_df["label"].values[i])
            row = {"query_id": qid, "repeat": repeat, "y_true": y_true, "y_pred": int(pred[i])}
            for fn, val in zip(feat_names, contrib[i]):
                row[fn] = float(val)
            contrib_rows.append(row)
            outcome_rows.append({"query_id": qid, "repeat": repeat, "y_true": y_true, "pred": int(pred[i])})

    contrib_df = pd.DataFrame(contrib_rows)
    outcome_df = pd.DataFrame(outcome_rows)

    # aggregate each query's outcome across its 10 repeat-occurrences via mean predicted prob is
    # not directly available here (pred is already thresholded per-repeat); use majority vote of
    # the 10 per-repeat hard predictions to classify TP/FN for this diagnostic, consistent with
    # "averaged over repeats".
    vote = outcome_df.groupby("query_id").agg(y_true=("y_true", "first"), pred_rate=("pred", "mean")).reset_index()
    vote["outcome"] = np.select(
        [
            (vote.pred_rate >= 0.5) & (vote.y_true == 1),
            (vote.pred_rate >= 0.5) & (vote.y_true == 0),
            (vote.pred_rate < 0.5) & (vote.y_true == 0),
            (vote.pred_rate < 0.5) & (vote.y_true == 1),
        ],
        ["TP", "FP", "TN", "FN"],
        default="?",
    )

    feat_cols = [c for c in contrib_df.columns if c not in ("query_id", "repeat", "y_true", "y_pred")]
    per_query_contrib = contrib_df.groupby("query_id")[feat_cols].mean().reset_index()
    per_query_contrib = per_query_contrib.merge(vote[["query_id", "outcome"]], on="query_id")

    fn_mean = per_query_contrib[per_query_contrib.outcome == "FN"][feat_cols].mean()
    tp_mean = per_query_contrib[per_query_contrib.outcome == "TP"][feat_cols].mean()
    diff = (fn_mean - tp_mean).sort_values()

    print("Top 5 features that lower FN scores most (avg per-query contribution, FN vs TP):")
    for fn in diff.index[:5]:
        print(f"  {fn}: FN avg={fn_mean[fn]:+.4f}  TP avg={tp_mean[fn]:+.4f}  diff={diff[fn]:+.4f}")

    q_group = [c for c in feat_cols if c.startswith("num__q_n_tokens") or c.startswith("cat__qword") or c.startswith("num__is_yes_no") or c.startswith("num__has_number")]
    cov_group = [c for c in feat_cols if any(c.startswith(f"num__{b}") for b in
                 ["C_mean", "C_min", "C_p25", "C_single", "delta_C", "C_rank1", "C_weighted", "C_weighted_min"])]
    retrieval_group = [c for c in feat_cols if any(c.startswith(f"num__{b}") for b in
                        ["s1", "s2", "s3", "s_mean", "s_std", "gap12", "gap13", "gap23"])]

    top5 = set(diff.index[:5])
    print(f"\nOf the top 5 most-negative-for-FN features: "
          f"{len(top5 & set(q_group))} are question-length/word-type, "
          f"{len(top5 & set(cov_group))} are coverage/alignment (C_*), "
          f"{len(top5 & set(retrieval_group))} are retrieval-score (s*/gap*).")

    return per_query_contrib, vote


# --------------------------------------------------------------------------
# Step 4: evaluate PP1 | PP1+A | PP1+B | PP1+C | PP1+A+B+C | Auto
# --------------------------------------------------------------------------
def fit_predict(df, cols, train_idx, test_idx, S, row_idx_by_qid, col_idx_by_qid, needs_rel):
    train_df, test_df = df.loc[train_idx], df.loc[test_idx]
    if needs_rel:
        train_qids = list(train_df["query_id"])
        eval_qids = train_qids + list(test_df["query_id"])
        merged = attach_rel_features(df.loc[np.concatenate([train_idx, test_idx])], S, row_idx_by_qid,
                                      col_idx_by_qid, train_qids, eval_qids)
        merged = merged.set_index("query_id")
        train_df = merged.loc[train_qids].reset_index()
        test_df = merged.loc[list(test_df["query_id"])].reset_index()

    pipe = make_pp1_lr_pipeline(cols)
    pipe.fit(train_df[cols], train_df["label"].values)
    proba = pipe.predict_proba(test_df[cols])[:, 1]
    pred = (proba >= 0.5).astype(int)
    return test_df["query_id"].values, test_df["label"].values, proba, pred


def run_outer_split(df, m3q_cols, repeat, fold, train_idx, test_idx, S, row_idx_by_qid, col_idx_by_qid):
    results_rows = []
    oof_rows = []
    per_set_scores = {}

    for set_name in TUNED_SET_NAMES:
        cols = m3q_cols + FEATURE_SET_EXTRAS[set_name]
        needs_rel = any(c in FEATURE_SET_EXTRAS[set_name] for c in B_FOLD_COLS)
        qids, y_true, proba, pred = fit_predict(df, cols, train_idx, test_idx, S, row_idx_by_qid,
                                                  col_idx_by_qid, needs_rel)
        m = compute_metrics(y_true, proba, pred)
        m.update({"split_type": "cv", "group": f"r{repeat}_f{fold}", "model": set_name})
        results_rows.append(m)
        for qid, yt, pr, yp in zip(qids, y_true, proba, pred):
            oof_rows.append({"split_type": "cv", "group": f"r{repeat}_f{fold}", "query_id": qid,
                              "model": set_name, "y_true": int(yt), "y_score": float(pr), "y_pred": int(yp)})
        per_set_scores[set_name] = m["balanced_accuracy"]

    # --- inner 5-fold CV for auto-selection (training part of this outer split only) ---
    train_df = df.loc[train_idx]
    inner_skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    inner_scores = {s: [] for s in TUNED_SET_NAMES}
    train_qids_arr = train_df["query_id"].values
    y_train_arr = train_df["label"].values
    for inner_train_pos, inner_val_pos in inner_skf.split(train_qids_arr, y_train_arr):
        inner_train_qids = train_qids_arr[inner_train_pos]
        inner_val_idx = train_df.index.values[inner_val_pos]
        inner_train_idx = train_df.index.values[inner_train_pos]
        for set_name in TUNED_SET_NAMES:
            cols = m3q_cols + FEATURE_SET_EXTRAS[set_name]
            needs_rel = any(c in FEATURE_SET_EXTRAS[set_name] for c in B_FOLD_COLS)
            _, yv, _, pv = fit_predict(df, cols, inner_train_idx, inner_val_idx, S, row_idx_by_qid,
                                        col_idx_by_qid, needs_rel)
            inner_scores[set_name].append(balanced_accuracy_score(yv, pv))
    inner_mean = {s: np.mean(v) for s, v in inner_scores.items()}
    auto_choice = max(inner_mean, key=inner_mean.get)

    auto_row = dict(next(r for r in results_rows if r["model"] == auto_choice))
    auto_row["model"] = "Auto"
    results_rows.append(auto_row)
    for r in oof_rows:
        if r["model"] == auto_choice:
            auto_r = dict(r)
            auto_r["model"] = "Auto"
            oof_rows.append(auto_r)

    return results_rows, oof_rows, auto_choice


def run_topic_holdout(df, m3q_cols, S, row_idx_by_qid, col_idx_by_qid):
    print("\n=== Topic hold-out (LeaveOneGroupOut) for PP1 and PP1+A+B+C ===")
    results_rows = []
    pooled = {s: {"y_true": [], "y_score": [], "y_pred": []} for s in ["PP1", "PP1+A+B+C"]}

    for topic in sorted(df["topic"].unique()):
        test_idx = df.index[df["topic"] == topic].to_numpy()
        train_idx = df.index[df["topic"] != topic].to_numpy()
        for set_name in ["PP1", "PP1+A+B+C"]:
            cols = m3q_cols + FEATURE_SET_EXTRAS[set_name]
            needs_rel = any(c in FEATURE_SET_EXTRAS[set_name] for c in B_FOLD_COLS)
            qids, y_true, proba, pred = fit_predict(df, cols, train_idx, test_idx, S, row_idx_by_qid,
                                                      col_idx_by_qid, needs_rel)
            pooled[set_name]["y_true"].extend(y_true.tolist())
            pooled[set_name]["y_score"].extend(proba.tolist())
            pooled[set_name]["y_pred"].extend(pred.tolist())

    for set_name in ["PP1", "PP1+A+B+C"]:
        p = pooled[set_name]
        m = compute_metrics(np.array(p["y_true"]), np.array(p["y_score"]), np.array(p["y_pred"]))
        m.update({"split_type": "topic_holdout", "group": "all_topics_pooled", "model": set_name})
        results_rows.append(m)
        print(f"  {set_name}: " + "  ".join(f"{k}={m[k]:.4f}" for k in REPORT_METRICS))

    return results_rows


def main():
    print(f"Reading (read-only) from {ADVISORY_DIR} and {HERE} ...")
    df, m3q_cols, S, row_idx_by_qid, col_idx_by_qid = load_data()
    splits = load_outer_splits(df)
    print(f"Loaded {len(df)} queries, {len(m3q_cols)} M3+Q cols, {len(splits)} saved splits, S shape {S.shape}.")

    ok, _ = step1_reproduce_pp1(df, m3q_cols, splits)
    if not ok:
        print("\nSTOPPING: PP1 reproduction outside tolerance. Not proceeding.")
        return
    print("PP1 reproduction within tolerance -- proceeding.\n")

    per_query_contrib, vote = step2_fn_diagnostic(df, m3q_cols, splits)

    print("\n=== Step 4: evaluating PP1 | PP1+A | PP1+B | PP1+C | PP1+A+B+C | Auto (50 splits) ===")
    all_results = []
    all_oof = []
    auto_choices = []
    for i, (repeat, fold, train_idx, test_idx) in enumerate(splits):
        print(f"  split {i+1}/50 (repeat={repeat} fold={fold})...", flush=True)
        results_rows, oof_rows, auto_choice = run_outer_split(
            df, m3q_cols, repeat, fold, train_idx, test_idx, S, row_idx_by_qid, col_idx_by_qid
        )
        all_results.extend(results_rows)
        all_oof.extend(oof_rows)
        auto_choices.append({"repeat": repeat, "fold": fold, "chosen": auto_choice})

    topic_results = run_topic_holdout(df, m3q_cols, S, row_idx_by_qid, col_idx_by_qid)
    all_results.extend(topic_results)

    results_df = pd.DataFrame(all_results)
    oof_df = pd.DataFrame(all_oof)
    results_df.to_csv(RESULTS_FEATURES_CSV, index=False, encoding="utf-8-sig")
    oof_df.to_csv(OOF_FEATURES_CSV, index=False, encoding="utf-8-sig")
    print(f"\nWrote {RESULTS_FEATURES_CSV}")
    print(f"Wrote {OOF_FEATURES_CSV}")

    print_step5_report(results_df, oof_df, pd.DataFrame(auto_choices), per_query_contrib, vote, df, m3q_cols)


# --------------------------------------------------------------------------
# Step 5: report
# --------------------------------------------------------------------------
def print_step5_report(results_df, oof_df, auto_choices_df, per_query_contrib, vote, df, m3q_cols):
    cv = results_df[results_df.split_type == "cv"]

    print("\n=== Step 5: summary table (mean +/- std over 50 splits) ===")
    g = cv.groupby("model")
    mean = g[REPORT_METRICS].mean()
    std = g[REPORT_METRICS].std()
    order = TUNED_SET_NAMES + ["Auto"]
    summary = mean.loc[order].round(4).astype(str) + " +/- " + std.loc[order].round(4).astype(str)
    print(summary.to_string())

    print("\n=== Comparisons vs PP1 (Nadeau-Bengio corrected resampled t-test) ===")
    pp1 = cv[cv.model == "PP1"].sort_values("group")
    for model in ["PP1+A", "PP1+B", "PP1+C", "PP1+A+B+C", "Auto"]:
        other = cv[cv.model == model].sort_values("group")
        for metric in ["balanced_accuracy", "roc_auc"]:
            diffs = other[metric].values - pp1[metric].values
            mean_diff, p = corrected_resampled_ttest(diffs)
            sig = "significant (p<0.05)" if p < 0.05 else "not significant"
            print(f"  {model} - PP1, {metric}: mean_delta={mean_diff:+.4f}, p={p:.4f} [{sig}]")

    print("\n=== Repeat win counts (per-repeat mean balanced_accuracy over its 5 folds, vs PP1) ===")
    cv2 = cv.copy()
    cv2["repeat"] = cv2["group"].str.extract(r"r(\d+)_f\d+").astype(int)
    per_repeat = cv2.groupby(["model", "repeat"])["balanced_accuracy"].mean().unstack(0)
    pp1_by_repeat = per_repeat["PP1"]
    for model in ["PP1+A", "PP1+B", "PP1+C", "PP1+A+B+C", "Auto"]:
        wins = (per_repeat[model] > pp1_by_repeat).sum()
        print(f"  {model} beat PP1 in {wins}/10 repeats")

    print("\n=== FP fixed / FN fixed / correct newly broken (vs PP1, aggregated over 10 repeats, cutoff 0.5) ===")
    def aggregate_outcome(model):
        sub = oof_df[(oof_df.split_type == "cv") & (oof_df.model == model)]
        agg = sub.groupby("query_id").agg(y_true=("y_true", "first"), mean_prob=("y_score", "mean")).reset_index()
        agg["pred"] = (agg["mean_prob"] >= 0.5).astype(int)
        return agg.set_index("query_id")

    pp1_agg = aggregate_outcome("PP1")
    for model in ["PP1+A", "PP1+B", "PP1+C", "PP1+A+B+C", "Auto"]:
        other_agg = aggregate_outcome(model)
        joined = pp1_agg.join(other_agg, lsuffix="_pp1", rsuffix="_other")
        fp_fixed = ((joined.y_true_pp1 == 0) & (joined.pred_pp1 == 1) & (joined.pred_other == 0)).sum()
        fn_fixed = ((joined.y_true_pp1 == 1) & (joined.pred_pp1 == 0) & (joined.pred_other == 1)).sum()
        newly_broken = (((joined.y_true_pp1 == joined.pred_pp1) & (joined.y_true_other != joined.pred_other))).sum()
        print(f"  {model}: FP fixed={fp_fixed}  FN fixed={fn_fixed}  correct->wrong (newly broken)={newly_broken}")

    print("\n=== New-feature averages: TP vs FP, TN vs FN (PP1 outcome groups); correlation with existing features ===")
    # Descriptive only: rel_top1/rel_max here use ALL 400 queries as the reference set
    # (still leave-one-out for the query itself), NOT the fold-aware values used in Step 4's
    # evaluation -- this table is for inspection, not for any model fit.
    from numpy import load as _np_load
    npz = _np_load(SCORES_PP2_NPZ)
    S_all = npz["S"].astype("float64")
    row_idx_by_qid = {qid: i for i, qid in enumerate(df["query_id"])}
    scores_df = pd.read_csv(RETRIEVAL_SCORES_CSV, dtype=str, keep_default_na=False).set_index("query_id")
    chunk_ids = list(npz["chunk_ids"])
    chunk_id_to_col = {cid: i for i, cid in enumerate(chunk_ids)}
    col_idx_by_qid_all = {}
    for qid in df["query_id"]:
        r = scores_df.loc[qid]
        col_idx_by_qid_all[qid] = tuple(chunk_id_to_col[r[f"rank{k}_chunk_id"]] for k in (1, 2, 3))
    all_qids = list(df["query_id"])
    rel_all = compute_rel_features(S_all, col_idx_by_qid_all, row_idx_by_qid, all_qids, all_qids)
    rel_all_df = pd.DataFrame(rel_all).T.reset_index().rename(columns={"index": "query_id"})

    df_desc = df.merge(rel_all_df, on="query_id", how="left", suffixes=("", "_global"))
    df_desc = df_desc.merge(vote[["query_id", "outcome"]], on="query_id")

    new_feats = A_COLS + B_STATIC_COLS + ["rel_top1_global", "rel_max_global"] + C_COLS
    df_desc_ren = df_desc.rename(columns={"rel_top1": "rel_top1_global", "rel_max": "rel_max_global"})
    for feat in new_feats:
        fp_tp = df_desc_ren[df_desc_ren.outcome.isin(["TP", "FP"])].groupby("outcome")[feat].mean()
        fn_tn = df_desc_ren[df_desc_ren.outcome.isin(["TN", "FN"])].groupby("outcome")[feat].mean()
        existing_num = [c for c in m3q_cols if c not in CATEGORICAL_COLS]
        corrs = df_desc_ren[[feat] + existing_num].corr()[feat].drop(feat)
        if df_desc_ren[feat].std() == 0 or corrs.abs().isna().all():
            corr_str = "N/A (feature is constant, zero variance)"
        else:
            best_corr_feat = corrs.abs().idxmax()
            corr_str = f"{best_corr_feat}={corrs[best_corr_feat]:+.3f}"
        print(f"  {feat}: TP={fp_tp.get('TP', float('nan')):+.4f} FP={fp_tp.get('FP', float('nan')):+.4f} | "
              f"TN={fn_tn.get('TN', float('nan')):+.4f} FN={fn_tn.get('FN', float('nan')):+.4f} | "
              f"max |corr| with existing M3+Q feature: {corr_str}")

    print("\n=== Topic hold-out results ===")
    th = results_df[results_df.split_type == "topic_holdout"]
    print(th[["model"] + REPORT_METRICS].to_string(index=False))

    print("\n=== Auto-selection: how often each feature set was chosen (50 splits) ===")
    print(auto_choices_df["chosen"].value_counts().to_string())

    print("\n=== Did the features help? ===")
    pp1_mean = cv[cv.model == "PP1"][["balanced_accuracy", "roc_auc"]].mean()
    for model in ["PP1+A", "PP1+B", "PP1+C", "PP1+A+B+C", "Auto"]:
        m_mean = cv[cv.model == model][["balanced_accuracy", "roc_auc"]].mean()
        other = cv[cv.model == model].sort_values("group")
        pp1s = cv[cv.model == "PP1"].sort_values("group")
        _, p_bal = corrected_resampled_ttest(other["balanced_accuracy"].values - pp1s["balanced_accuracy"].values)
        _, p_roc = corrected_resampled_ttest(other["roc_auc"].values - pp1s["roc_auc"].values)
        sig = p_bal < 0.05 or p_roc < 0.05
        verdict = "a significant improvement" if sig else "NOT a significant improvement (do not call this a win)"
        print(f"  {model}: balanced_accuracy {m_mean.balanced_accuracy:.4f} (PP1 {pp1_mean.balanced_accuracy:.4f}), "
              f"roc_auc {m_mean.roc_auc:.4f} (PP1 {pp1_mean.roc_auc:.4f}) -> {verdict}")


if __name__ == "__main__":
    main()
