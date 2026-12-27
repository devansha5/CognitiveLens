"""Dependency-free local CognitiveLens server with SQLite session persistence."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
from datetime import datetime, timezone
import argparse
import json
import math
import re
import sqlite3
import uuid
import hashlib
import hmac
import secrets
import time
import threading
from http.cookies import SimpleCookie

ROOT = Path(__file__).resolve().parent
EXPERIMENTS = {"stroop", "nback", "switch", "reaction", "typing", "search"}
MAX_BODY = 256_000
DB = ROOT / "data" / "sessions.sqlite3"

def connect():
    DB.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB)
    db.execute("CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, payload TEXT NOT NULL)")
    columns = {row[1] for row in db.execute("PRAGMA table_info(sessions)")}
    if "owner" not in columns:
        db.execute("ALTER TABLE sessions ADD COLUMN owner TEXT NOT NULL DEFAULT 'legacy'")
    db.execute("CREATE INDEX IF NOT EXISTS session_owner_idx ON sessions(owner, created_at)")
    db.execute("CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, salt TEXT NOT NULL, digest TEXT NOT NULL)")
    db.execute("CREATE TABLE IF NOT EXISTS account_tokens (digest TEXT PRIMARY KEY, account_id TEXT NOT NULL, expires REAL NOT NULL)")
    db.commit()
    return db

def token_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def password_digest(password,salt):
    return hashlib.pbkdf2_hmac("sha256",password.encode(),bytes.fromhex(salt),600_000).hex()

def validate_credentials(username,password):
    if not isinstance(username,str) or re.fullmatch(r"[A-Za-z0-9_]{3,24}",username) is None:
        raise ValueError("Use 3–24 letters, numbers, or underscores for your username.")
    if not isinstance(password,str) or not 10 <= len(password) <= 128:
        raise ValueError("Use a password of 10–128 characters.")

def register_account(username,password,guest_owner,migrate=False):
    validate_credentials(username,password)
    if type(migrate) is not bool:
        raise ValueError("Invalid migration choice")
    uid=str(uuid.uuid4());salt=secrets.token_hex(16);digest=password_digest(password,salt)
    with connect() as db:
        try:
            db.execute("INSERT INTO accounts VALUES (?,?,?,?)",(uid,username,salt,digest))
        except sqlite3.IntegrityError:
            raise ValueError("That username is unavailable.")
        if migrate:
            db.execute("UPDATE sessions SET owner=? WHERE owner=?",("account:"+uid,guest_owner))
    return uid,username

def verify_account(username,password):
    validate_credentials(username,password)
    with connect() as db:
        row=db.execute("SELECT id,username,salt,digest FROM accounts WHERE username=?",(username,)).fetchone()
    salt=row[2] if row else "00"*16
    result=password_digest(password,salt)
    if not row or not hmac.compare_digest(result,row[3]):
        raise ValueError("Incorrect username or password.")
    return row[0],row[1]

def issue_auth(uid):
    token=secrets.token_urlsafe(32)
    with connect() as db:
        db.execute("DELETE FROM account_tokens WHERE expires<?",(time.time(),))
        db.execute("INSERT INTO account_tokens VALUES (?,?,?)",(token_digest(token),uid,time.time()+30*86400))
    return token

def get_auth(token):
    if not token:return None
    with connect() as db:
        return db.execute("SELECT accounts.id,accounts.username FROM account_tokens JOIN accounts ON account_tokens.account_id=accounts.id WHERE account_tokens.digest=? AND account_tokens.expires>?",(token_digest(token),time.time())).fetchone()

def revoke_auth(token):
    if token:
        with connect() as db:db.execute("DELETE FROM account_tokens WHERE digest=?",(token_digest(token),))

def finite_number(value, lo, hi):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and lo <= value <= hi

def validate_session(payload):
    """Reject free-form records and unexpected fields rather than retaining them."""
    if not isinstance(payload, dict) or not {"experiment","trials","behavior","effort"} <= set(payload) or not set(payload) <= {"experiment","trials","behavior","effort","ratings","pointer_heatmaps","participant_id","ratings_confirmed"}:
        raise ValueError("Invalid session structure")
    if payload["experiment"] not in EXPERIMENTS:
        raise ValueError("Unknown experiment")
    trials = payload["trials"]
    if not isinstance(trials,list) or not 2 <= len(trials) <= 100:
        raise ValueError("Invalid trial count")
    for t in trials:
        if not isinstance(t,dict) or set(t) != {"condition","correct","rt_ms","omitted"}:
            raise ValueError("Invalid trial structure")
        if t["condition"] not in {"lower","higher"} or not isinstance(t["correct"],bool) or not isinstance(t["omitted"],bool):
            raise ValueError("Invalid trial values")
        if not finite_number(t["rt_ms"],0,120_000):
            raise ValueError("Invalid reaction time")
    if {t["condition"] for t in trials} != {"lower","higher"}:
        raise ValueError("Both conditions are required")
    behavior = payload["behavior"]
    keys = {"cursor_distance_px","cursor_events","key_intervals","mean_key_interval_ms","key_pause_fraction"}
    if not isinstance(behavior,dict) or set(behavior) != keys:
        raise ValueError("Invalid behavior summary")
    limits = {"cursor_distance_px":1e8,"cursor_events":1e7,"key_intervals":1e7,"mean_key_interval_ms":120_000,"key_pause_fraction":1}
    for key, maximum in limits.items():
        if not finite_number(behavior[key],0,maximum):
            raise ValueError("Invalid behavior summary")
    if not finite_number(payload["effort"],0,10):
        raise ValueError("Effort must be 0–10")
    if "ratings" in payload:
        ratings=payload["ratings"]
        if not isinstance(ratings,dict) or set(ratings)!={"mental","physical","time","difficulty","effort","frustration"} or not all(finite_number(x,0,10) for x in ratings.values()):
            raise ValueError("Invalid workload ratings")
        if ratings["effort"]!=payload["effort"]:
            raise ValueError("Inconsistent effort rating")
    if "participant_id" in payload and (not isinstance(payload["participant_id"],str) or re.fullmatch(r"P-[A-F0-9]{8}",payload["participant_id"]) is None):
        raise ValueError("Invalid anonymous participant code")
    if "ratings_confirmed" in payload:
        if not isinstance(payload["ratings_confirmed"],bool):
            raise ValueError("Invalid rating confirmation")
        if payload["ratings_confirmed"] and "ratings" not in payload:
            raise ValueError("Confirmed ratings are required")
    if "pointer_heatmaps" in payload:
        heatmaps=payload["pointer_heatmaps"]
        if not isinstance(heatmaps,dict) or set(heatmaps)!={"lower","higher"}:
            raise ValueError("Invalid pointer density summary")
        for bins in heatmaps.values():
            if not isinstance(bins,list) or len(bins)!=96 or any(not isinstance(x,int) or isinstance(x,bool) or x<0 or x>1e7 for x in bins):
                raise ValueError("Invalid pointer density grid")
    return payload

def save_session(payload,owner="legacy"):
    validate_session(payload)
    record = {"id": str(uuid.uuid4()), "created_at": datetime.now(timezone.utc).isoformat(), **payload}
    with connect() as db:
        db.execute("INSERT INTO sessions (id,created_at,payload,owner) VALUES (?,?,?,?)", (record["id"],record["created_at"],json.dumps(record,allow_nan=False),owner))
    return record

def list_sessions(owner="legacy"):
    with connect() as db:
        return [json.loads(row[0]) for row in db.execute("SELECT payload FROM sessions WHERE owner=? ORDER BY created_at DESC LIMIT 200",(owner,))]

_attempts={}
_attempt_lock=threading.Lock()
def auth_attempt_allowed(key):
    with _attempt_lock:
        now=time.monotonic();recent=[t for t in _attempts.get(key,[]) if now-t<60]
        if len(recent)>=12:return False
        _attempts[key]=recent+[now]
        return True

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        self.pending_cookies=[]
        super().__init__(*args,directory=str(ROOT / "static"),**kwargs)
    def cookie(self,name):
        try:
            cookies=SimpleCookie(self.headers.get("Cookie",""))
            return cookies[name].value if name in cookies else None
        except Exception:
            return None
    def set_cookie(self,name,value,max_age):
        # The server is loopback HTTP only. Public TLS deployments must use Secure cookies.
        self.pending_cookies.append(f"{name}={value}; Path=/; HttpOnly; SameSite=Strict; Max-Age={max_age}")
    def guest_owner(self):
        token=self.cookie("cl_guest")
        if not token or re.fullmatch(r"[A-Za-z0-9_-]{43}",token) is None:
            token=secrets.token_urlsafe(32)
            self.set_cookie("cl_guest",token,365*86400)
        return "guest:"+token_digest(token)
    def identity(self):
        auth=get_auth(self.cookie("cl_auth"))
        return ("account:"+auth[0],auth[1]) if auth else (self.guest_owner(),None)
    def same_origin(self):
        origin=self.headers.get("Origin")
        expected="http://"+self.headers.get("Host","")
        return origin is None or origin==expected
    def read_json(self):
        if not self.same_origin() or self.headers.get("Content-Type","").split(";")[0]!="application/json":
            raise ValueError("Use a same-origin JSON request")
        length=int(self.headers.get("Content-Length","0"))
        if not 0 < length <= MAX_BODY:
            raise ValueError("Invalid request size")
        data=json.loads(self.rfile.read(length))
        if not isinstance(data,dict):raise ValueError("Invalid request")
        return data
    def json_response(self, data, status=200):
        content=json.dumps(data,allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(content)))
        self.send_header("Cache-Control","no-store")
        self.end_headers()
        self.wfile.write(content)
    def do_GET(self):
        path=urlparse(self.path).path
        if path=="/api/sessions":
            return self.json_response(list_sessions(self.identity()[0]))
        if path=="/api/account":
            return self.json_response({"username":self.identity()[1],"available":True})
        if path.startswith("/api/"):
            return self.json_response({"error":"Not found"},404)
        super().do_GET()
    def do_POST(self):
        path=urlparse(self.path).path
        if path not in {"/api/sessions","/api/register","/api/login","/api/logout"}:
            return self.json_response({"error":"Not found"},404)
        try:
            data=self.read_json()
            if path=="/api/sessions":
                return self.json_response(save_session(data,self.identity()[0]),201)
            if path=="/api/logout":
                revoke_auth(self.cookie("cl_auth"))
                self.set_cookie("cl_auth","",0)
                return self.json_response({"signed_out":True})
            if not auth_attempt_allowed(self.client_address[0]):
                return self.json_response({"error":"Too many attempts. Please wait a minute."},429)
            if path=="/api/register":
                if not {"username","password"}<=set(data) or not set(data)<={"username","password","migrate"}:raise ValueError("Invalid request")
                uid,name=register_account(data["username"],data["password"],self.guest_owner(),data.get("migrate",False))
            else:
                if set(data)!={"username","password"}:raise ValueError("Invalid request")
                uid,name=verify_account(data["username"],data["password"])
            revoke_auth(self.cookie("cl_auth"))
            self.set_cookie("cl_auth",issue_auth(uid),30*86400)
            return self.json_response({"username":name},201 if path=="/api/register" else 200)
        except (ValueError,TypeError,KeyError,json.JSONDecodeError) as exc:
            self.json_response({"error":str(exc)},400)
    def do_DELETE(self):
        if urlparse(self.path).path!="/api/sessions":
            return self.json_response({"error":"Not found"},404)
        if not self.same_origin():
            return self.json_response({"error":"Cross-origin request denied"},403)
        with connect() as db:
            db.execute("DELETE FROM sessions WHERE owner=?",(self.identity()[0],))
        self.json_response({"deleted":True})
    def end_headers(self):
        for cookie in self.pending_cookies:self.send_header("Set-Cookie",cookie)
        self.pending_cookies=[]
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Content-Security-Policy","default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
        super().end_headers()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=8765)
    args=parser.parse_args()
    with connect(): pass
    print(f"CognitiveLens is running at http://127.0.0.1:{args.port}",flush=True)
    ThreadingHTTPServer(("127.0.0.1",args.port),Handler).serve_forever()
if __name__=="__main__": main()
