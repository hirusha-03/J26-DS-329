"""Sign-in check for the hosted API.

Off by default so local development is unchanged; hosted services set API_REQUIRE_AUTH=1.
Same rule as the apps: a valid Supabase session plus an active row in supervisor_accounts.
Any doubt (Supabase unreachable, unexpected answer) refuses the request.
"""
import hashlib
import os
import threading
import time

import httpx
from fastapi import Header, HTTPException

from app.core.config import SUPABASE_ANON_KEY, SUPABASE_URL

CACHE_SECONDS = 300
CACHE_MAX = 1000
_cache: dict[str, float] = {}  # token hash -> allowed until (monotonic)
_lock = threading.Lock()


def auth_required() -> bool:
    return os.getenv("API_REQUIRE_AUTH", "0").strip().lower() in {"1", "true", "yes"}


def _is_allowed(token: str) -> bool:
    """True = active supervisor, False = not allowed. Raises httpx.HTTPError if Supabase fails."""
    headers = {"apikey": SUPABASE_ANON_KEY, "Authorization": f"Bearer {token}"}
    with httpx.Client(base_url=SUPABASE_URL, headers=headers, timeout=10) as client:
        user = client.get("/auth/v1/user")
        if user.status_code in {401, 403}:
            return False
        user.raise_for_status()
        email = user.json().get("email")
        if not email:
            return False
        rows = client.get(
            "/rest/v1/supervisor_accounts",
            params={"select": "email", "email": f"eq.{email}", "is_active": "eq.true", "limit": "1"},
        )
        rows.raise_for_status()
        return bool(rows.json())


def require_user(authorization: str | None = Header(default=None)) -> None:
    if not auth_required():
        return
    scheme, _, token = (authorization or "").partition(" ")
    token = token.strip()
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Sign in to use this service.")
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise HTTPException(503, "Sign-in check is not configured on the server.")

    key = hashlib.sha256(token.encode()).hexdigest()
    now = time.monotonic()
    with _lock:
        if _cache.get(key, 0) > now:
            return
    try:
        allowed = _is_allowed(token)
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Couldn't check your sign-in. Try again.") from None
    if not allowed:
        raise HTTPException(401, "Sign in with an approved account.")
    with _lock:
        if len(_cache) >= CACHE_MAX:
            _cache.clear()
        _cache[key] = now + CACHE_SECONDS
