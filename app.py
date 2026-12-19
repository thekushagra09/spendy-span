"""Run with python app.py locally. A hosted WSGI server imports application."""
from hashlib import pbkdf2_hmac, sha256
from http.cookies import SimpleCookie, CookieError
from http import HTTPStatus
from pathlib import Path
from time import time
import hmac
import json
import re
import secrets
import db as storage
import sys

import ledger

ROOT = Path(__file__).resolve().parent
LIFETIME = 12 * 3600
STATIC = {"/": ("index.html", "text/html"), "/style.css": ("style.css", "text/css"),
          "/app.js": ("app.js", "text/javascript"), "/leaf.svg": ("leaf.svg", "image/svg+xml")}


class Problem(Exception):
    def __init__(self, code, message):
        self.code, self.message = code, message


def password_hash(password, salt):
    return pbkdf2_hmac("sha256", password.encode(), salt, 600_000)


def authenticate(db, data, register):
    name, password = data.get("username"), data.get("password")
    if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z0-9_]{3,24}", name):
        raise ledger.Invalid("Use 3–24 letters, numbers or underscores for your username.")
    if not isinstance(password, str) or not 12 <= len(password) <= 128 or not password.strip():
        raise ledger.Invalid("Use a password with 12 to 128 characters.")
    if register:
        salt = secrets.token_bytes(16)
        owner = db.execute("INSERT INTO users(username,salt,password_hash) VALUES(%s,%s,%s)",
                           (name, salt.hex(), password_hash(password, salt).hex())).lastrowid
    else:
        row = db.execute("SELECT * FROM users WHERE username=%s", (name,)).fetchone()
        candidate = password_hash(password, bytes.fromhex(row["salt"]) if row else bytes(16))
        if not row or not hmac.compare_digest(candidate.hex(), row["password_hash"]):
            raise Problem(403, "Check your username and password.")
        owner, name = row["id"], row["username"]
    token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(24)
    db.execute("INSERT INTO sessions VALUES(%s,%s,%s,%s)",
               (sha256(token.encode()).hexdigest(), owner, csrf, int(time()) + LIFETIME))
    return token, {"username": name, "csrf": csrf}


def limit_attempts(db, client):
    """Limit account creation and login work in this small demo."""
    now = int(time())
    db.execute("DELETE FROM attempts WHERE attempted_at <= %s", (now - 300,))
    db.execute("DELETE FROM sessions WHERE expires <= %s", (now,))
    count = db.execute("SELECT COUNT(*) AS total FROM attempts WHERE client=%s", (client,)).fetchone()["total"]
    if count >= 15:
        raise Problem(429, "Too many attempts. Wait five minutes and try again.")
    db.execute("INSERT INTO attempts(client,attempted_at) VALUES(%s, %s)", (client, now))
    db.commit()  # Count unsuccessful attempts even if authentication fails.


def read_data(env):
    # A cross-site HTML form cannot send this custom header or JSON content type.
    if (env.get("HTTP_X_SPENDY_SPAN") != "1" or
            env.get("CONTENT_TYPE", "").split(";")[0] != "application/json" or
            env.get("HTTP_SEC_FETCH_SITE", "same-origin") not in ("same-origin", "none")):
        raise Problem(403, "Open spendy-span in its own tab and try again.")
    try:
        length = int(env.get("CONTENT_LENGTH") or "0")
        if not 0 < length <= 4096:
            raise ValueError
        data = json.loads(env["wsgi.input"].read(length).decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError
        return data
    except (UnicodeError, ValueError, RecursionError):
        raise Problem(400, "Invalid request.") from None


def make_app(config, secure=True):
    cookie_name = "__Host-spendy-span" if secure else "spendy-span_dev"

    def cookie(value, age):
        return ("Set-Cookie", f"{cookie_name}={value}; Path=/; Max-Age={age}; HttpOnly; "
                "SameSite=Lax" + ("; Secure" if secure else ""))

    def api(db, env, route, method, headers):
        jar = SimpleCookie()
        try:
            jar.load(env.get("HTTP_COOKIE", ""))
        except CookieError:
            jar.clear()
        token = jar[cookie_name].value if cookie_name in jar else ""
        digest = sha256(token.encode()).hexdigest()
        user = db.execute("""
            SELECT user_id, username, csrf FROM sessions JOIN users ON users.id=sessions.user_id
            WHERE token_hash=%s AND expires>%s""", (digest, int(time()))).fetchone()
        if method == "GET" and route == "/api/session":
            return {"username": user["username"] if user else None,
                    "csrf": user["csrf"] if user else None, "categories": ledger.CATEGORIES}
        data = read_data(env) if method == "POST" else {}
        if method == "POST" and route in ("/api/register", "/api/login"):
            if user:
                raise Problem(409, "You are signed in. Reload this tab.")
            limit_attempts(db, env.get("REMOTE_ADDR", "unknown"))
            token, profile = authenticate(db, data, route == "/api/register")
            headers.append(cookie(token, LIFETIME))
            return profile
        if not user:
            raise Problem(401, "Sign in to access your expenses.")
        if not hmac.compare_digest(user["csrf"].encode(), env.get("HTTP_X_CSRF", "").encode()):
            raise Problem(401, "Your session changed. Reload this tab.")
        owner = user["user_id"]
        if method == "GET" and route == "/api/report":
            from urllib.parse import parse_qs
            period = parse_qs(env.get("QUERY_STRING", "")).get("period", [""])[0]
            return ledger.report(db, owner, period)
        if method == "POST":
            if route == "/api/budget":
                if not ledger.budgets_available(db):
                    raise Problem(409, "Monthly budgets need the database upgrade.")
                ledger.change_budget(db, owner, data)
                return {"ok": True}
            if route == "/api/save":
                return {"id": ledger.save(db, owner, data)}
            if route == "/api/delete":
                ledger.delete(db, owner, data.get("id"))
                return {"ok": True}
            if route == "/api/logout":
                db.execute("DELETE FROM sessions WHERE token_hash=%s", (digest,))
                headers.append(cookie("", 0))
                return {"ok": True}
        raise Problem(404, "Unknown route.")

    def serve(env, start_response):
        method, route = env["REQUEST_METHOD"], env["PATH_INFO"]
        headers = [("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff"),
                   ("Referrer-Policy", "no-referrer"), ("X-Frame-Options", "DENY"),
                   ("Content-Security-Policy", "default-src 'self'; base-uri 'none'; "
                    "frame-ancestors 'none'; form-action 'self'; object-src 'none'")]
        status, content = 200, "application/json"
        try:
            if method == "GET" and route in STATIC:
                file, content = STATIC[route]
                response = (ROOT / "static" / file).read_bytes()
            elif route.startswith("/api/") and method in ("GET", "POST"):
                with storage.database(config) as db:
                    response = json.dumps(api(db, env, route, method, headers)).encode()
            else:
                raise Problem(404, "Page not found.")
        except Problem as err:
            status, response = err.code, json.dumps({"error": err.message}).encode()
        except ledger.Invalid as err:
            status, response = 400, json.dumps({"error": str(err)}).encode()
        except (UnicodeError, ValueError):
            status, response = 400, b'{"error":"Invalid input."}'
        except storage.Duplicate:
            status, response = 409, b'{"error":"Choose a different username."}'
        except storage.DatabaseError:
            status, response = 503, b'{"error":"Database busy or unavailable. Try again."}'
        if status >= 400:
            headers = [h for h in headers if h[0] != "Set-Cookie"]
        headers += [("Content-Type", content + "; charset=utf-8"), ("Content-Length", str(len(response)))]
        start_response(f"{status} {HTTPStatus(status).phrase}", headers)
        return [response]
    return serve


if __name__ == "__main__":
    from wsgiref.simple_server import make_server
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    try:
        config = storage.settings(prompt=True)
        info = storage.check(config)
    except storage.DatabaseError as error:
        sys.exit(str(error))
    print(f"MySQL {info['version']} connected to {info['db_name']}.")
    dev = make_app(config, secure=False)
    with make_server("127.0.0.1", port, dev) as server:
        print(f"spendy-span running at http://127.0.0.1:{port}/   (Ctrl+C to stop)", flush=True)
        server.serve_forever()
