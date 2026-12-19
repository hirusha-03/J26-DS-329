"""One-time setup for the advisory live-demo API on a fresh clone.

    python scripts/setup.py          # run from backend/ml/advisory/

Creates .venv-features (git-ignored) if missing, installs
requirements-features.txt into it, confirms the committed data/model
artifacts are present, pre-fetches the BGE-M3 weights into the local
Hugging Face cache, and checks backend/.env for the OpenRouter key.
Stdlib only outside the venv subprocess calls.
"""
import os
import subprocess
import sys
import venv
from pathlib import Path

ADVISORY_DIR = Path(__file__).resolve().parents[1]
VENV_DIR = ADVISORY_DIR / ".venv-features"
VENV_PYTHON = VENV_DIR / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
BACKEND_ENV = ADVISORY_DIR.parents[1] / ".env"

REQUIRED_FILES = [
    ADVISORY_DIR / "index" / "faiss.index",
    ADVISORY_DIR / "index" / "chunks.json",
    ADVISORY_DIR / "index" / "config.json",
    ADVISORY_DIR / "outputs" / "cache" / "chunk_tok_vecs.pkl",
    ADVISORY_DIR / "outputs" / "models" / "sufficiency_lr_m3q.joblib",
    ADVISORY_DIR / "outputs" / "models" / "model_card.json",
    ADVISORY_DIR / "outputs" / "feature_blocks.json",
]


def check_required_files() -> None:
    pdfs = sorted((ADVISORY_DIR / "data" / "raw").glob("*.pdf"))
    if len(pdfs) != 1:
        raise SystemExit(
            f"Expected exactly one PDF in data/raw/, found {len(pdfs)}: "
            f"{[p.name for p in pdfs]}. This should already be committed — "
            "check your checkout."
        )
    missing = [str(p.relative_to(ADVISORY_DIR)) for p in REQUIRED_FILES if not p.is_file()]
    if missing:
        raise SystemExit(
            "Missing committed artifacts (should already be in git):\n  "
            + "\n  ".join(missing)
        )
    print("All required data/model artifacts present.")


def ensure_venv() -> None:
    if VENV_PYTHON.is_file():
        print(f"{VENV_DIR.name} already exists, reusing it.")
        return
    print(f"Creating {VENV_DIR.name} ...")
    venv.create(VENV_DIR, with_pip=True)


def install_requirements() -> None:
    print("Installing requirements-features.txt ...")
    subprocess.run(
        [str(VENV_PYTHON), "-m", "pip", "install", "-q",
         "-r", str(ADVISORY_DIR / "requirements-features.txt")],
        check=True,
    )


def prefetch_bge_m3() -> None:
    print("Pre-fetching BGE-M3 weights into the local Hugging Face cache ...")
    code = (
        "import sys; sys.path.insert(0, 'src'); "
        "import config; from FlagEmbedding import BGEM3FlagModel; "
        "BGEM3FlagModel(config.EMBEDDING_MODEL, use_fp16=False); "
        "print('BGE-M3 cached and ready.')"
    )
    env = dict(os.environ)
    env["HF_HUB_OFFLINE"] = "0"
    env["TRANSFORMERS_OFFLINE"] = "0"
    subprocess.run(
        [str(VENV_PYTHON), "-c", code],
        cwd=str(ADVISORY_DIR),
        env=env,
        check=True,
    )


def check_env_keys() -> None:
    if not BACKEND_ENV.is_file():
        print(f"WARNING: {BACKEND_ENV} not found — copy backend/.env.example to "
              "backend/.env and fill in OPENROUTER_API_KEY / ADVISORY_LLM_MODEL.")
        return
    text = BACKEND_ENV.read_text(encoding="utf-8")
    for key in ("OPENROUTER_API_KEY", "ADVISORY_LLM_MODEL"):
        line = next((l for l in text.splitlines() if l.strip().startswith(f"{key}=")), None)
        if not line or not line.split("=", 1)[1].strip():
            print(f"WARNING: {key} is not set in {BACKEND_ENV}. "
                  "The API will still start but will fall back to the top-passage "
                  "answer instead of calling an LLM.")


def main() -> None:
    check_required_files()
    ensure_venv()
    install_requirements()
    prefetch_bge_m3()
    check_env_keys()
    print("\nSetup complete. Start the API with:")
    print(f"  {VENV_PYTHON} -m uvicorn src.api:app --host 127.0.0.1 --port 8001")


if __name__ == "__main__":
    main()
