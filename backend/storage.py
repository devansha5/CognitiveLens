"""Storage adapters, with PostgreSQL persistence and an explicit local SQLite fallback."""
from datetime import datetime, timezone, timedelta
from pathlib import Path
import hmac
import json
import secrets
import time
import uuid
import server as legacy
from tools.ingest_research import load_data, import_postgres, study_stats

ROOT = Path(__file__).resolve().parents[1]

class LocalStore:
    """Compatibility adapter for existing private local SQLite files."""
    def initialize(self):
        with legacy.connect(): pass
    def list_sessions(self, owner):return legacy.list_sessions(owner)
    def save_session(self, owner, payload):return legacy.save_session(payload, owner)
    def delete_sessions(self, owner):
        with legacy.connect() as db: db.execute("DELETE FROM sessions WHERE owner=?",(owner,))
    def register(self, username,password,guest_owner,migrate):return legacy.register_account(username,password,guest_owner,migrate)
    def verify(self, username,password):return legacy.verify_account(username,password)
    def issue_token(self, uid):return legacy.issue_auth(uid)
    def authenticate(self, token):return legacy.get_auth(token)
    def revoke(self, token):return legacy.revoke_auth(token)
    def research(self):
        datasets=load_data()
        return {"studies":datasets,"summary":{s["metadata"]["id"]:study_stats(s) for s in datasets}}

class PostgresStore:
    """Normalized session/trial tables; indexed owner lookups and source-separated research."""
    def __init__(self, dsn):
        if not dsn:raise ValueError("A PostgreSQL DATABASE_URL is required")
        self.dsn=dsn
    def connect(self):
        import psycopg
        return psycopg.connect(self.dsn)
    def initialize(self):
        import_postgres(load_data(), self.dsn)
    def list_sessions(self, owner):
        query="""SELECT s.id, s.created_at, s.experiment, s.participant_id, s.effort, s.ratings_confirmed,
                 s.ratings,s.behavior,s.pointer_heatmaps,
                 COALESCE((SELECT jsonb_agg(jsonb_build_object('condition',t.condition_name,'correct',t.correct,'rt_ms',t.rt_ms,'omitted',t.omitted) ORDER BY t.trial_index)
                 FROM experiment_trials t WHERE t.session_id=s.id),'[]'::jsonb)
                 FROM experiment_sessions s WHERE s.owner=%s ORDER BY created_at DESC LIMIT 200"""
        with self.connect() as db:
            result=[]
            for row in db.execute(query,(owner,)):
                rec={"id":str(row[0]),"created_at":row[1].astimezone(timezone.utc).isoformat(),"experiment":row[2],"effort":float(row[4]),"behavior":row[7],"trials":row[9]}
                for key,index in (("participant_id",3),("ratings_confirmed",5),("ratings",6),("pointer_heatmaps",8)):
                    if row[index] is not None:rec[key]=row[index]
                result.append(rec)
            return result
    def save_session(self, owner, payload):
        from psycopg.types.json import Jsonb
        legacy.validate_session(payload)
        uid=str(uuid.uuid4());created=datetime.now(timezone.utc)
        with self.connect() as db:
            def optional_json(k):return Jsonb(payload[k]) if k in payload else None
            db.execute("""INSERT INTO experiment_sessions(id,owner,created_at,experiment,participant_id,effort,ratings_confirmed,ratings,behavior,pointer_heatmaps)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (uid,owner,created,payload["experiment"],payload.get("participant_id"),payload["effort"],payload.get("ratings_confirmed"),optional_json("ratings"),Jsonb(payload["behavior"]),optional_json("pointer_heatmaps")))
            with db.cursor() as cur:
                cur.executemany("INSERT INTO experiment_trials(session_id,trial_index,condition_name,correct,rt_ms,omitted) VALUES (%s,%s,%s,%s,%s,%s)",
                    [(uid,i,t["condition"],t["correct"],t["rt_ms"],t["omitted"]) for i,t in enumerate(payload["trials"],1)])
        return {"id":uid,"created_at":created.isoformat(),**payload}
    def delete_sessions(self, owner):
        with self.connect() as db:db.execute("DELETE FROM experiment_sessions WHERE owner=%s",(owner,))
    def register(self, username,password,guest_owner,migrate=False):
        from psycopg.errors import UniqueViolation
        legacy.validate_credentials(username,password)
        if type(migrate) is not bool:raise ValueError("Invalid migration choice")
        if not guest_owner.startswith("guest:"):raise ValueError("Invalid guest ownership scope")
        uid=str(uuid.uuid4());salt=secrets.token_hex(16);digest=legacy.password_digest(password,salt)
        try:
            with self.connect() as db:
                db.execute("INSERT INTO accounts(id,username,salt,digest) VALUES (%s,%s,%s,%s)",(uid,username,salt,digest))
                if migrate:db.execute("UPDATE experiment_sessions SET owner=%s WHERE owner=%s",("account:"+uid,guest_owner))
        except UniqueViolation as exc:raise ValueError("That username is unavailable.") from exc
        return uid,username
    def verify(self, username,password):
        legacy.validate_credentials(username,password)
        with self.connect() as db:
            row=db.execute("SELECT id,username,salt,digest FROM accounts WHERE lower(username)=lower(%s)",(username,)).fetchone()
        guess=legacy.password_digest(password,row[2] if row else "00"*16)
        if not row or not hmac.compare_digest(guess,row[3]):raise ValueError("Incorrect username or password.")
        return str(row[0]),row[1]
    def issue_token(self,uid):
        token=secrets.token_urlsafe(32)
        with self.connect() as db:
            db.execute("DELETE FROM account_tokens WHERE expires_at<now()")
            db.execute("INSERT INTO account_tokens(digest,account_id,expires_at) VALUES (%s,%s,%s)",(legacy.token_digest(token),uid,datetime.now(timezone.utc)+timedelta(days=30)))
        return token
    def authenticate(self,token):
        if not token:return None
        with self.connect() as db:
            row=db.execute("SELECT a.id,a.username FROM account_tokens t JOIN accounts a ON a.id=t.account_id WHERE t.digest=%s AND t.expires_at>now()",(legacy.token_digest(token),)).fetchone()
        return (str(row[0]),row[1]) if row else None
    def revoke(self,token):
        if token:
            with self.connect() as db:db.execute("DELETE FROM account_tokens WHERE digest=%s",(legacy.token_digest(token),))
    def research(self):
        with self.connect() as db:
            studies=[]
            for sid,meta in db.execute("SELECT id,metadata FROM research_studies ORDER BY id"):
                rows=[]
                for r in db.execute("SELECT subject_id,measure,condition_name,study_day,collection_year,measurement_value,unit FROM research_observations WHERE study_id=%s ORDER BY subject_id,study_day,condition_name",(sid,)):
                    rows.append(dict(zip(("subject","measure","condition","day","year","value","unit"),r)))
                studies.append({"metadata":meta,"observations":rows})
            return {"studies":studies,"summary":{s["metadata"]["id"]:study_stats(s) for s in studies}}
