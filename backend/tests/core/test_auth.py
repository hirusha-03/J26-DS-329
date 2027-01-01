import httpx
import pytest
from fastapi.testclient import TestClient

from app.core import auth
from app.main import app

client = TestClient(app)
PREDICT = "/api/disease/predict"
BEARER = {"Authorization": "Bearer good-token"}


@pytest.fixture(autouse=True)
def hosted(monkeypatch):
    monkeypatch.setenv("API_REQUIRE_AUTH", "1")
    monkeypatch.setattr(auth, "SUPABASE_URL", "http://supabase.test")
    monkeypatch.setattr(auth, "SUPABASE_ANON_KEY", "key")
    auth._cache.clear()
    yield
    auth._cache.clear()


def supabase_says(monkeypatch, user, rows=None, calls=None):
    """Answer the two Supabase calls made by the real _is_allowed()."""
    real = httpx.Client

    def handler(request):
        if calls is not None:
            calls.append(request.url.path)
        status, body = user if request.url.path == "/auth/v1/user" else rows
        return httpx.Response(status, json=body)

    monkeypatch.setattr(auth.httpx, "Client", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))


def test_every_api_route_except_model_status_is_protected():
    """A new router added without the sign-in check fails here."""
    open_routes = []
    for path, methods in app.openapi()["paths"].items():
        for method in methods:
            res = client.request(method.upper(), path.replace("{", "").replace("}", ""))
            if res.status_code != 401:
                open_routes.append((method, path))
    assert sorted(open_routes) == [("get", "/api/disease/status"), ("get", "/health")]


def test_bad_token_is_refused(monkeypatch):
    supabase_says(monkeypatch, (401, {}))
    assert client.post(PREDICT, headers=BEARER).status_code == 401


def test_signed_in_but_not_active_supervisor_is_refused(monkeypatch):
    supabase_says(monkeypatch, (200, {"email": "a@test.local"}), (200, []))
    assert client.post(PREDICT, headers=BEARER).status_code == 401


def test_active_supervisor_passes_and_is_cached(monkeypatch):
    calls = []
    supabase_says(monkeypatch, (200, {"email": "a@test.local"}), (200, [{"email": "a@test.local"}]), calls)
    # 422 = past the sign-in check, stopped by the missing photo.
    assert client.post(PREDICT, headers=BEARER).status_code == 422
    assert client.post(PREDICT, headers=BEARER).status_code == 422
    assert len(calls) == 2


def test_supabase_failure_refuses(monkeypatch):
    supabase_says(monkeypatch, (500, {}))
    assert client.post(PREDICT, headers=BEARER).status_code == 503


def test_local_development_needs_no_sign_in(monkeypatch):
    monkeypatch.delenv("API_REQUIRE_AUTH")
    assert client.post(PREDICT).status_code == 422
