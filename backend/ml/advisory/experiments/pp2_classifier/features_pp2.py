"""PP2 feature-building for the evidence-sufficiency classifier.

Step 1 (gate): re-encodes all 400 queries and all 92 indexed chunks with
BGE-M3 using the exact same settings as src/features.py (model name,
max_length, dense-vector normalization), and confirms the resulting
s1/s2/s3 match outputs/features.csv within 0.001. If they don't, this
script stops before building anything.

Note: index/chunks.json, index/config.json, index/faiss.index,
outputs/cache/chunk_tok_vecs.pkl, AND data/raw/*.pdf are missing from the
live repo (confirmed with the user to be an unrelated, pre-existing gap --
not something this task touched). Because data/raw/*.pdf is missing,
src/config.py raises FileNotFoundError at import time (it requires exactly
one PDF there), which means src/features.py cannot be imported either (it
imports config). FEATURES_ENV_NAME and MAX_LENGTH below are therefore
declared directly -- copied from src/features.py, which was read (not
executed) to confirm their values -- rather than imported, since importing
is blocked by this unrelated environment gap, not by anything in this
script. Chunk text/section titles are read from the verified-identical
backup copy made earlier this session
(E:/Research/tmp/advisory_pp1_backup/index/chunks.json), read-only.

Step 3 builds three fixed, pre-registered feature groups:
  A) title_top1, title_max, title_gap -- BGE-M3 dense similarity between
     the question and section titles.
  B) rel_top1, rel_max, q_margin -- relative/standardized retrieval scores.
     rel_top1/rel_max need PER-FOLD training-only passage statistics (with
     leave-one-out for training queries), so only their raw ingredient (the
     full 400x92 query-chunk similarity matrix) is written here, to
     scores_pp2.npz; eval_pp2.py computes rel_top1/rel_max fresh inside each
     outer/inner fold. q_margin is fold-independent (uses only the query's
     own row) and is written directly to features_pp2.csv.
  C) unit_needed, unit_missing -- simple rule-based features (see
     UNIT_NEEDED_STEMS / UNIT_TYPE_PATTERNS below for the full, fixed rule
     list, written from general Sinhala quantity/measurement vocabulary,
     not from specific query IDs or from the earlier error analysis).

Outputs (this directory only): features_pp2.csv, scores_pp2.npz.
"""

import json
import re
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ADVISORY_DIR = HERE.parent.parent

# Mirrors src/features.py exactly (read, not imported -- see module
# docstring: importing it transitively crashes on the missing data/raw PDF).
FEATURES_ENV_NAME = "BAAI/bge-m3"
MAX_LENGTH = 512


def load_model():
    from FlagEmbedding import BGEM3FlagModel

    return BGEM3FlagModel(FEATURES_ENV_NAME, use_fp16=False)


QUERIES_MASTER_CSV = ADVISORY_DIR / "data" / "queries" / "queries_master.csv"
FEATURES_CSV = ADVISORY_DIR / "outputs" / "features.csv"
RETRIEVAL_SCORES_CSV = ADVISORY_DIR / "outputs" / "retrieval_scores.csv"

# index/chunks.json is missing from the live repo (see module docstring);
# using the verified-identical backup copy, read-only, per user confirmation.
BACKUP_CHUNKS_JSON = Path(r"E:\Research\tmp\advisory_pp1_backup\index\chunks.json")

FEATURES_PP2_CSV = HERE / "features_pp2.csv"
SCORES_PP2_NPZ = HERE / "scores_pp2.npz"

S1_S2_S3_TOLERANCE = 0.001


# --------------------------------------------------------------------------
# Step 1 (gate): recompute s1/s2/s3 with fresh BGE-M3 encoding
# --------------------------------------------------------------------------
def load_data():
    queries_df = pd.read_csv(QUERIES_MASTER_CSV, dtype=str, keep_default_na=False)[["query_id", "sinhala_query"]]
    scores_df = pd.read_csv(RETRIEVAL_SCORES_CSV, dtype=str, keep_default_na=False)
    feat_df = pd.read_csv(FEATURES_CSV, dtype=str, keep_default_na=False)
    chunks = json.load(open(BACKUP_CHUNKS_JSON, encoding="utf-8"))
    return queries_df, scores_df, feat_df, chunks


def encode_dense(model, texts):
    out = model.encode(texts, max_length=MAX_LENGTH, return_dense=True,
                        return_sparse=False, return_colbert_vecs=False)
    vecs = np.asarray(out["dense_vecs"], dtype="float32")
    vecs = vecs / np.linalg.norm(vecs, axis=1, keepdims=True)
    return vecs


def step1_recompute_check(model, queries_df, scores_df, feat_df, chunks):
    print("=== Step 1: recompute s1/s2/s3 with fresh BGE-M3 encoding (same settings as src/features.py) ===")
    print(f"  model={FEATURES_ENV_NAME!r} max_length={MAX_LENGTH}")

    chunk_ids = [c["chunk_id"] for c in chunks]
    chunk_id_to_col = {cid: i for i, cid in enumerate(chunk_ids)}
    chunk_texts = [c["text"] for c in chunks]

    t0 = time.time()
    query_dense = encode_dense(model, queries_df["sinhala_query"].tolist())
    chunk_dense = encode_dense(model, chunk_texts)
    print(f"  encoded {len(queries_df)} queries + {len(chunks)} chunks in {time.time()-t0:.1f}s")

    S = query_dense @ chunk_dense.T  # (400, 92)

    scores_df = scores_df.set_index("query_id")
    feat_df = feat_df.set_index("query_id")

    max_abs_diff = 0.0
    n_checked = 0
    for i, qid in enumerate(queries_df["query_id"]):
        row = scores_df.loc[qid]
        for rank, col in [(1, "rank1_chunk_id"), (2, "rank2_chunk_id"), (3, "rank3_chunk_id")]:
            cidx = chunk_id_to_col[row[col]]
            recomputed = float(S[i, cidx])
            official = float(feat_df.loc[qid, f"s{rank}"])
            diff = abs(recomputed - official)
            max_abs_diff = max(max_abs_diff, diff)
            n_checked += 1

    print(f"  checked {n_checked} scores (400 queries x 3 ranks); max abs diff = {max_abs_diff:.6f}")
    ok = max_abs_diff <= S1_S2_S3_TOLERANCE
    print(f"  STEP 1 GATE: {'PASS' if ok else 'FAIL'} (tolerance {S1_S2_S3_TOLERANCE})")
    return ok, S, query_dense, chunk_dense, chunk_ids, chunk_id_to_col


# --------------------------------------------------------------------------
# Step 3A: section-title match
# --------------------------------------------------------------------------
def build_title_features(model, queries_df, query_dense, chunks, chunk_ids, chunk_id_to_col, scores_df):
    print("\n=== Step 3A: section-title match ===")
    unique_titles = sorted(set(c["section_title"] for c in chunks))
    title_to_idx = {t: i for i, t in enumerate(unique_titles)}
    title_dense = encode_dense(model, unique_titles)

    chunk_title_idx = np.array([title_to_idx[c["section_title"]] for c in chunks])
    S_title_all = query_dense @ title_dense.T  # (400, n_unique_titles)
    S_ctitle = S_title_all[:, chunk_title_idx]  # (400, 92) -- title sim per chunk column

    rows = []
    for i, qid in enumerate(queries_df["query_id"]):
        row = scores_df.loc[qid]
        c1 = chunk_id_to_col[row["rank1_chunk_id"]]
        c2 = chunk_id_to_col[row["rank2_chunk_id"]]
        c3 = chunk_id_to_col[row["rank3_chunk_id"]]
        title_top1 = float(S_ctitle[i, c1])
        title_max = float(max(S_ctitle[i, c1], S_ctitle[i, c2], S_ctitle[i, c3]))
        title_best_anywhere = float(S_ctitle[i, :].max())
        title_gap = title_max - title_best_anywhere
        rows.append({"query_id": qid, "title_top1": title_top1, "title_max": title_max, "title_gap": title_gap})

    print(f"  {len(unique_titles)} unique section titles encoded; title_gap range "
          f"[{min(r['title_gap'] for r in rows):.4f}, {max(r['title_gap'] for r in rows):.4f}] "
          f"(0 = best-matching title is among the retrieved 3; negative = a better match exists elsewhere)")
    return pd.DataFrame(rows), S_ctitle


# --------------------------------------------------------------------------
# Step 3B (fold-independent part): q_margin
# --------------------------------------------------------------------------
def build_q_margin(queries_df, S):
    print("\n=== Step 3B (fold-independent part): q_margin ===")
    row_mean = S.mean(axis=1)
    row_std = S.std(axis=1)
    s1 = S.max(axis=1)  # s1 is the top score among all 92 for this query (== rank-1 retrieval score)
    q_margin = (s1 - row_mean) / row_std
    df = pd.DataFrame({"query_id": queries_df["query_id"], "q_margin": q_margin})
    print(f"  q_margin range [{q_margin.min():.4f}, {q_margin.max():.4f}]")
    return df


# --------------------------------------------------------------------------
# Step 3C: unit match (rule-based, fixed before seeing results)
# --------------------------------------------------------------------------
# General Sinhala stems signalling that a question is asking for a quantity,
# size, percentage, temperature, or duration. Written from general Sinhala
# interrogative/measurement vocabulary (grammar and common nouns), not from
# specific query IDs or from the prior error analysis.
UNIT_NEEDED_STEMS = [
    # generic amount / quantity nouns
    "ප්‍රමාණ", "ගණන",
    # percentage
    "ප්‍රතිශත",
    # temperature
    "උෂ්ණත්ව", "අංශක",
    # duration / time-span nouns
    "කාලය", "කාලයක්", "දවස", "මාස", "අවුරුද්ද", "පැය", "විනාඩි", "සති",
    # size / dimension nouns
    "උස", "දිග", "ගැඹුර", "පළල", "බර",
]
# qword == "how_much" is itself a general amount-asking interrogative
# (src/features.py QWORD_PREFIX_STEMS["how_much"]); treated as an
# additional unit_needed trigger below.

# English unit patterns to look for in the 3 retrieved passages (the guide
# text is in English). Four general measurement categories matching the
# "amount, size, percentage, temperature, duration" definition.
UNIT_TYPE_PATTERNS = {
    "percentage": re.compile(r"\d+(\.\d+)?\s*%"),
    "temperature": re.compile(r"\d+(\.\d+)?\s*°?\s*[CF]\b|\d+(\.\d+)?\s*degrees?\b", re.IGNORECASE),
    "duration": re.compile(r"\d+(\.\d+)?\s*(second|minute|hour|day|week|month|year)s?\b", re.IGNORECASE),
    "amount_size": re.compile(
        r"\d+(\.\d+)?\s*(mm|cm|m|meters?|metres?|feet|foot|ft|inch(es)?|kg|grams?|\bg\b|lbs?|pounds?|acres?|liters?|litres?)\b",
        re.IGNORECASE,
    ),
}


def unit_needed_for_question(text, qword):
    if qword == "how_much":
        return True
    return any(stem in text for stem in UNIT_NEEDED_STEMS)


def unit_present_in_passages(passages_text):
    return any(p.search(passages_text) for p in UNIT_TYPE_PATTERNS.values())


def build_unit_features(queries_df, feat_df, labels_or_chunks_text_by_qid):
    print("\n=== Step 3C: unit match (rule-based) ===")
    print("  unit_needed_stems:", UNIT_NEEDED_STEMS, "+ qword=='how_much'")
    print("  unit_type_patterns (checked against passage text):")
    for name, pat in UNIT_TYPE_PATTERNS.items():
        print(f"    {name}: {pat.pattern}")

    rows = []
    for qid, text in zip(queries_df["query_id"], queries_df["sinhala_query"]):
        qword = feat_df.loc[qid, "qword"]
        needed = unit_needed_for_question(text, qword)
        if needed:
            passages_text = labels_or_chunks_text_by_qid[qid]
            missing = not unit_present_in_passages(passages_text)
        else:
            missing = False
        rows.append({"query_id": qid, "unit_needed": int(needed), "unit_missing": int(missing)})

    df = pd.DataFrame(rows)
    print(f"  unit_needed=1 for {df['unit_needed'].sum()}/{len(df)} questions; "
          f"of those, unit_missing=1 for {df['unit_missing'].sum()}")
    return df


def main():
    print(f"Reading (read-only) from {ADVISORY_DIR}, and chunk text/titles from the verified backup copy "
          f"({BACKUP_CHUNKS_JSON}) since index/chunks.json is missing from the live repo (see docstring)...")
    queries_df, scores_df, feat_df, chunks = load_data()
    feat_df_idx = feat_df.set_index("query_id")
    scores_df_idx = scores_df.set_index("query_id")

    chunk_id_to_text = {c["chunk_id"]: c["text"] for c in chunks}
    passages_text_by_qid = {}
    for qid in queries_df["query_id"]:
        row = scores_df_idx.loc[qid]
        texts = [chunk_id_to_text[row[f"rank{r}_chunk_id"]] for r in (1, 2, 3)]
        passages_text_by_qid[qid] = "\n".join(texts)

    print("Loading BGEM3FlagModel (use_fp16=False, CPU, offline)...")
    t0 = time.time()
    model = load_model()
    print(f"Model loaded in {time.time()-t0:.1f}s")

    ok, S, query_dense, chunk_dense, chunk_ids, chunk_id_to_col = step1_recompute_check(
        model, queries_df, scores_df, feat_df, chunks
    )
    if not ok:
        print("\nSTOPPING: s1/s2/s3 recompute did not match outputs/features.csv within tolerance. "
              "Not building any features.")
        return

    title_df, S_ctitle = build_title_features(
        model, queries_df, query_dense, chunks, chunk_ids, chunk_id_to_col, scores_df_idx
    )
    qmargin_df = build_q_margin(queries_df, S)
    unit_df = build_unit_features(queries_df, feat_df_idx, passages_text_by_qid)

    out = title_df.merge(qmargin_df, on="query_id").merge(unit_df, on="query_id")
    out.to_csv(FEATURES_PP2_CSV, index=False, encoding="utf-8-sig")
    print(f"\nWrote {FEATURES_PP2_CSV} ({len(out)} rows, columns: {list(out.columns)})")

    np.savez(
        SCORES_PP2_NPZ,
        S=S.astype("float32"),
        query_ids=np.array(queries_df["query_id"].tolist()),
        chunk_ids=np.array(chunk_ids),
    )
    print(f"Wrote {SCORES_PP2_NPZ} (S: {S.shape}, query_ids: {len(chunk_ids)} chunks)")


if __name__ == "__main__":
    main()
