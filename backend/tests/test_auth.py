import jwt

from tests.conftest import register


def test_register_login_and_me(client):
    headers = register(client, "alice@example.com", "recruiter", name="Alice")
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    body = me.json()
    assert body["email"] == "alice@example.com" and body["role"] == "recruiter"
    assert "password_hash" not in body

    r = client.post("/api/auth/login", json={"email": "ALICE@example.com", "password": "Passw0rd!"})
    assert r.status_code == 200
    assert r.json()["token_type"] == "bearer"


def test_duplicate_email_rejected(client):
    register(client, "bob@example.com")
    r = client.post("/api/auth/register", json={"email": "bob@example.com", "password": "Passw0rd!", "full_name": "Bob"})
    assert r.status_code == 409


def test_weak_password_rejected(client):
    r = client.post("/api/auth/register", json={"email": "c@example.com", "password": "short", "full_name": "C"})
    assert r.status_code == 422
    r = client.post("/api/auth/register", json={"email": "c@example.com", "password": "onlyletters", "full_name": "Cc"})
    assert r.status_code == 422


def test_wrong_password(client):
    register(client, "dan@example.com")
    r = client.post("/api/auth/login", json={"email": "dan@example.com", "password": "WrongPass1"})
    assert r.status_code == 401


def test_missing_invalid_and_expired_token(client):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    expired = jwt.encode({"sub": "1", "role": "recruiter", "exp": 1}, "test-secret-key-for-pytest-only-0123456789",
                         algorithm="HS256")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
    forged = jwt.encode({"sub": "1", "role": "recruiter", "exp": 9999999999}, "wrong-secret", algorithm="HS256")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_password_change(client):
    h = register(client, "eve@example.com")
    r = client.put("/api/auth/me", json={"current_password": "bad", "new_password": "NewPassw0rd"}, headers=h)
    assert r.status_code == 400
    r = client.put("/api/auth/me", json={"current_password": "Passw0rd!", "new_password": "NewPassw0rd"}, headers=h)
    assert r.status_code == 200
    assert client.post("/api/auth/login", json={"email": "eve@example.com", "password": "NewPassw0rd"}).status_code == 200


def test_candidate_cannot_access_recruiter_endpoints(client, candidate):
    for method, url in [("get", "/api/candidates"), ("get", "/api/dashboard/summary"), ("get", "/api/dashboard/analytics"),
                        ("post", "/api/jobs"), ("get", "/api/jobs/1/rankings")]:
        r = getattr(client, method)(url, headers=candidate, **({"json": {}} if method == "post" else {}))
        assert r.status_code == 403, (url, r.status_code)
