"""Account-scoped, append-only workout history."""
import hashlib
import json
import os
import re
import secrets
import time
from collections import deque
from contextlib import contextmanager
from pathlib import Path
from threading import Lock, BoundedSemaphore
from typing import Literal
from uuid import UUID

import psycopg
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, HTTPException, Request, Response
from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2.id_token import verify_oauth2_token
from psycopg.rows import dict_row
from pydantic import BaseModel, Field, AwareDatetime, SecretStr

router = APIRouter(prefix="/api/journal")
cookie = "__Host-kinetic"
challenge_cookie = "__Host-kinetic-google"
hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)
dummy = hasher.hash(secrets.token_urlsafe(24))
guard = Lock()
slots = BoundedSemaphore(5)
attempts = {}
catalog = json.loads((Path(__file__).parent / "web/src/guides.json").read_text(encoding="utf-8-sig"))
units = {x["id"]: x.get("unit") for x in catalog}


class Credentials(BaseModel):
    username: str = Field(pattern=r"^[a-zA-Z0-9_.-]{3,40}$")
    password: SecretStr = Field(min_length=12, max_length=128)
    recovery: SecretStr | None = Field(default=None, max_length=128)


class GoogleCredential(BaseModel):
    credential: SecretStr = Field(min_length=1, max_length=8192)


class Entry(BaseModel):
    id: UUID
    at: AwareDatetime
    exercise: str = Field(max_length=100)
    reps: int = Field(gt=0, le=100000)
    kg: float | None = Field(default=None, ge=0, le=999)
    source: Literal["Manual", "Form Lab"]
    unit: Literal["m", "s"] | None = None


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def require_journal(request):
    # Cross-origin forms cannot set this header. No cross-origin API access.
    if request.headers.get("x-kinetic") != "journal" or request.headers.get("sec-fetch-site") == "cross-site":
        raise HTTPException(403, "Open your journal in Kinetic.")


@contextmanager
def database(request):
    require_journal(request)
    if not os.getenv("DATABASE_URL") or not slots.acquire(timeout=3):
        raise HTTPException(503, "Journal unavailable. Please retry.")
    try:
        with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row,
                             connect_timeout=10,
                             sslrootcert=os.getenv("PGSSLROOTCERT", "/etc/ssl/certs/ca-certificates.crt"),
                             sslmode="verify-full") as db:
            db.execute("SET LOCAL statement_timeout = '12s'")
            yield db
    except psycopg.errors.UniqueViolation:
        raise HTTPException(409, "Choose a different username.") from None
    except psycopg.Error as exc:
        reason = next((tag for tag in ("certificate","password authentication failed","timeout","resolve","requires","SSL","channel binding","unsupported","does not exist","endpoint","invalid","permission denied") if tag in str(exc)), "other")
        print("Journal error", type(exc).__name__, exc.sqlstate, reason)
        raise HTTPException(503, "Could not confirm the journal update. Please retry.") from None
    finally:
        slots.release()


def limit(request, name):
    now = time.monotonic()
    with guard:
        for key, bucket in list(attempts.items()):
            if bucket[-1] < now - 300:
                del attempts[key]
        for key, count in [(("user", name), 12), (("client", request.client.host), 60), ("all", 300)]:
            bucket = attempts.setdefault(key, deque())
            while bucket and bucket[0] < now - 300:
                bucket.popleft()
            if len(bucket) >= count:
                raise HTTPException(429, "Too many attempts. Retry in five minutes.")
            bucket.append(now)


def session(db, request):
    row = db.execute("""SELECT a.id, a.username, a.display_name FROM kinetic.accounts a
        JOIN kinetic.sessions s ON a.id=s.owner WHERE s.digest=%s AND s.expires>now()""",
        (digest(request.cookies.get(cookie, "")),)).fetchone()
    if not row:
        raise HTTPException(401, "Sign in to save your workouts.")
    db.execute("SELECT set_config('kinetic.account', %s, true)", (str(row["id"]),))
    return row


def history(db, user):
    rows = db.execute("""SELECT id, logged_at AS "at", exercise, reps, kg, source, unit
        FROM kinetic.entries WHERE owner=%s ORDER BY logged_at DESC, id""", (user["id"],)).fetchall()
    label = user["username"]
    if label.startswith("google:"):
        label = user.get("display_name") or "Google account"
    return {"user": {"id": user["id"], "username": label}, "records": rows}


def google_display_name(claims):
    def clean(key):
        value = claims.get(key)
        return " ".join(value.replace("\x00", "").split()) if isinstance(value, str) else ""

    name = clean("name") or " ".join(filter(None, (clean("given_name"), clean("family_name"))))
    return name[:150] or None


def start_session(db, user, request, response):
    token = secrets.token_urlsafe(32)
    db.execute("DELETE FROM kinetic.sessions WHERE expires<=now() OR digest=%s",
               (digest(request.cookies.get(cookie, "")),))
    db.execute("INSERT INTO kinetic.sessions VALUES (%s,%s,now()+interval '14 days')",
               (digest(token), user["id"]))
    db.execute("SELECT set_config('kinetic.account', %s, true)", (str(user["id"]),))
    response.set_cookie(cookie, token, max_age=1209600, secure=True, httponly=True, samesite="lax")
    return history(db, user)


def google_client():
    value = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    return value if re.fullmatch(r"[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com", value) else None


@router.get("/google")
def google_config(request: Request, response: Response):
    require_journal(request)
    client = google_client()
    if not client:
        return {"clientId": None}
    challenge = secrets.token_urlsafe(32)
    response.set_cookie(challenge_cookie, challenge, max_age=900, secure=True, httponly=True, samesite="strict")
    return {"clientId": client, "nonce": digest(challenge)}


@router.post("/account/google")
def google_account(body: GoogleCredential, request: Request, response: Response):
    require_journal(request)
    client = google_client()
    challenge = request.cookies.get(challenge_cookie)
    if not client or not challenge:
        raise HTTPException(401, "Reopen Sign in and try Google again.")
    limit(request, "google:" + request.client.host)
    try:
        transport = GoogleRequest()
        claims = verify_oauth2_token(body.credential.get_secret_value(),
                                    lambda *args, **kwargs: transport(*args, **{**kwargs, "timeout": 8}),
                                    audience=client)
    except TransportError:
        raise HTTPException(503, "Google is unavailable. Try again shortly.") from None
    except (ValueError, GoogleAuthError, KeyError, TypeError):
        raise HTTPException(401, "Google sign-in failed. Try again.") from None
    subject = claims.get("sub")
    if (not isinstance(subject, str) or not subject or claims.get("aud") != client
            or claims.get("nonce") != digest(challenge)):
        raise HTTPException(401, "Reopen Sign in and try Google again.")

    # The colon is excluded by Credentials. A password user cannot claim this
    # namespace, even if their username matches a Google email or display name.
    name = "google:" + digest(subject)
    with database(request) as db:
        user = db.execute("""INSERT INTO kinetic.accounts AS a
            (username,password_hash,recovery_hash,display_name)
            VALUES (%s,'!','!',%s) ON CONFLICT (username) DO UPDATE
            SET display_name=COALESCE(EXCLUDED.display_name, a.display_name)
            RETURNING id,username,display_name""", (name, google_display_name(claims))).fetchone()
        response.delete_cookie(challenge_cookie, secure=True, httponly=True, samesite="strict")
        return start_session(db, user, request, response)


@router.post("/account/{action}")
def account(action: Literal["register", "login", "recover"], credentials: Credentials,
            request: Request, response: Response):
    name = credentials.username.lower()
    limit(request, name)
    secret = credentials.password.get_secret_value()
    recovery = secrets.token_urlsafe(24) if action != "login" else None
    with database(request) as db:
        if action == "register":
            user = db.execute("""INSERT INTO kinetic.accounts(username,password_hash,recovery_hash)
                VALUES (%s,%s,%s) RETURNING id,username""",
                (name, hasher.hash(secret), digest(recovery))).fetchone()
        elif action == "recover":
            code = credentials.recovery.get_secret_value() if credentials.recovery else ""
            user = db.execute("""UPDATE kinetic.accounts SET password_hash=%s,recovery_hash=%s
                WHERE username=%s AND recovery_hash=%s RETURNING id,username""",
                (hasher.hash(secret), digest(recovery), name, digest(code))).fetchone()
            if not user:
                raise HTTPException(401, "Check your username and recovery code.")
            db.execute("DELETE FROM kinetic.sessions WHERE owner=%s", (user["id"],))
        else:
            user = db.execute("""SELECT id,username,password_hash FROM kinetic.accounts
                WHERE username=%s FOR UPDATE""", (name,)).fetchone()
            try:
                hasher.verify(user.pop("password_hash") if user else dummy, secret)
            except VerifyMismatchError:
                raise HTTPException(401, "Check your username and password.") from None
        result = start_session(db, user, request, response)
    return {**result, "recovery": recovery}


@router.post("/logout")
def logout(request: Request, response: Response):
    with database(request) as db:
        db.execute("DELETE FROM kinetic.sessions WHERE digest=%s",
                   (digest(request.cookies.get(cookie, "")),))
    response.delete_cookie(cookie, secure=True, httponly=True)
    return {"ok": True}


@router.get("")
def read(request: Request):
    if not request.cookies.get(cookie):
        return {"user": None, "records": []}
    with database(request) as db:
        return history(db, session(db, request))


@router.post("")
def append(entries: list[Entry], request: Request):
    if not 1 <= len(entries) <= 500 or any(
        e.exercise not in units or e.unit != units[e.exercise] for e in entries
    ):
        raise HTTPException(422, "Check the selected exercises and units.")
    with database(request) as db:
        user = session(db, request)
        if request.headers.get("x-account") != str(user["id"]):
            raise HTTPException(409, "Account changed. Refresh before saving.")
        with db.cursor() as cur:
            cur.executemany("""INSERT INTO kinetic.entries
                (owner,id,logged_at,exercise,reps,kg,source,unit)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (owner,id) DO NOTHING""",
                [(user["id"], e.id, e.at, e.exercise, e.reps, e.kg, e.source, e.unit) for e in entries])
        result = history(db, user)
        by_id = {row["id"]:row for row in result["records"]}
        if any(e.model_dump() != by_id.get(e.id) for e in entries):
            raise HTTPException(409, "An existing set has different details. Your original is unchanged.")
        return result
