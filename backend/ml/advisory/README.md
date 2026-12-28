
# Vanilla Advisory System

A multilingual agricultural advisory module integrating **cross-lingual retrieval, evidence-sufficiency prediction, and Retrieval-Augmented Generation (RAG)** to support Sinhala-language vanilla cultivation queries using an English knowledge base.

The module uses **BGE-M3 embeddings and FAISS** for semantic retrieval, followed by a machine learning classifier to determine whether the retrieved evidence is sufficient for answer generation.

## Project Structure

```text
advisory/
├── data/
│   ├── raw/                    # Source knowledge base documents
│   ├── queries/                # Sinhala queries and labeling sheets
│   └── labels/                 # Annotated sufficiency labels
├── index/                      # FAISS index and retrieval metadata
├── src/
│   ├── config.py               # Centralized configuration
│   ├── build_index.py          # Document processing and vector indexing
│   ├── retrieve.py             # Cross-lingual passage retrieval
│   ├── test_retrieval.py       # Retrieval testing and verification
│   ├── prepare_labeling_data.py # Annotation dataset preparation
│   ├── features.py             # Sufficiency feature extraction
│   ├── train_eval.py           # Classifier training and evaluation
│   ├── error_analysis.py       # Error analysis and feature importance
│   ├── rag.py                  # RAG-based answer generation
│   └── pipeline.py             # End-to-end advisory pipeline
├── notebooks/                  # Exploratory experiments
├── outputs/                    # Experimental results and visualizations
├── requirements.txt            # Python dependencies
└── README.md                   # Project documentation
```

## Core Components

- **Knowledge Base Indexing** — Document preprocessing, chunking, and FAISS vector indexing.
- **Cross-Lingual Retrieval** — Retrieval of Top-3 English passages for Sinhala queries using BGE-M3.
- **Evidence Sufficiency Prediction** — Binary classification of retrieved evidence as `SUFFICIENT` or `INSUFFICIENT`.
- **Model Evaluation** — Comparison of threshold-based, Logistic Regression, and XGBoost classifiers using stratified 5-fold cross-validation.
- **RAG Integration** — Evidence-aware routing to support grounded advisory responses.

## Setup

Research/training venv (build_index.py, train_eval.py, error_analysis.py):

```bash
cd backend\ml\advisory
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

Live demo API venv (rag.py, api.py — FlagEmbedding, openai, fastapi, uvicorn):

```bash
cd backend\ml\advisory
python -m venv .venv-features
.venv-features\Scripts\activate
pip install -r requirements-features.txt
```

### One-time setup (fresh clone)

The KB PDF, FAISS index, and the one cache file the live API needs
(`outputs/cache/chunk_tok_vecs.pkl`) are committed to git, so no index-building
step is required. Run the setup script instead of following manual steps:

```bash
cd backend/ml/advisory
python scripts/setup.py
```

This creates `.venv-features` if missing, installs
`requirements-features.txt`, verifies all committed artifacts are present,
pre-fetches the BGE-M3 weights into the local Hugging Face cache, and warns if
`OPENROUTER_API_KEY` / `ADVISORY_LLM_MODEL` aren't set in `backend/.env` (see
`backend/.env.example` — the API still starts without them, falling back to
the top passage instead of an LLM answer).

Re-run it any time — it's idempotent and safe on an existing `.venv-features`.

If you're rebuilding the index from a new KB PDF or retraining the sufficiency
classifier, see `src/build_index.py` and `src/features.py` (research `.venv`,
not `.venv-features`); `features.py` additionally needs
`data/queries/queries_master.csv`.

### Running the live demo API

```bash
cd backend\ml\advisory
.venv-features\Scripts\python.exe -m uvicorn src.api:app --host 127.0.0.1 --port 8001
```

Never pass `--reload` — it would load BGE-M3 a second time. See
`src/api.py` for the alternative invocation from `backend/` (so it can run
alongside `uvicorn app.main:app --reload --port 8000`, which uses the
separate `backend/.venv`).
