"""FastAPI application. Configured PostgreSQL by default; local SQLite available explicitly."""
from contextlib import asynccontextmanager
from pathlib import Path
import json
import os
import re
import secrets
import logging
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware
from backend.storage import PostgresStore, LocalStore
from backend.email_reports import email_enabled, build_message, deliver, allow_delivery
from server import token_digest, auth_attempt_allowed, MAX_BODY

ROOT=Path(__file__).resolve().parents[1]
log=logging.getLogger(__name__)

def create_app(store=None):
    if store is None:
        store=LocalStore() if os.getenv("CL_STORAGE")=="sqlite" else PostgresStore(os.environ.get("DATABASE_URL"))
    secure=os.getenv("CL_SECURE_COOKIES","0")=="1"
    origins={x.strip().rstrip("/") for x in os.getenv("CL_ALLOWED_ORIGINS","").split(",") if x.strip()}
    hosts=[x.strip() for x in os.getenv("CL_ALLOWED_HOSTS","localhost,127.0.0.1").split(",") if x.strip()]
    @asynccontextmanager
    async def lifespan(app):
        await run_in_threadpool(store.initialize)
        yield
    app=FastAPI(title="CognitiveLens API",version="1.0.0",lifespan=lifespan)
    app.add_middleware(TrustedHostMiddleware,allowed_hosts=hosts)
    app.state.store=store
    def set_cookie(res,name,value,max_age):
        res.set_cookie(name,value,max_age=max_age,httponly=True,samesite="strict",secure=secure,path="/")
    def guest_owner(req,res):
        token=req.cookies.get("cl_guest","")
        if not re.fullmatch(r"[A-Za-z0-9_-]{43}",token):
            token=secrets.token_urlsafe(32);set_cookie(res,"cl_guest",token,365*86400)
        return "guest:"+token_digest(token)
    def identity(req,res):
        auth=store.authenticate(req.cookies.get("cl_auth"))
        return ("account:"+auth[0],auth[1]) if auth else (guest_owner(req,res),None)
    def check_origin(req):
        origin=req.headers.get("origin")
        expected=f"{req.url.scheme}://{req.url.netloc}"
        if origin and origin not in ({expected}|origins):
            raise HTTPException(403,"Cross-origin request denied")
    async def parse(req):
        check_origin(req)
        if req.headers.get("content-type","").split(";")[0]!="application/json":
            raise HTTPException(415,"Use a JSON request")
        chunks=[];size=0
        async for part in req.stream():
            size+=len(part)
            if size>MAX_BODY:raise HTTPException(413,"Request too large")
            chunks.append(part)
        try:data=json.loads(b"".join(chunks))
        except (ValueError,UnicodeError) as exc:raise HTTPException(400,"Invalid JSON") from exc
        if not isinstance(data,dict):raise HTTPException(400,"Invalid request")
        return data
    @app.exception_handler(HTTPException)
    async def err(req,exc):
        return JSONResponse({"error":exc.detail},status_code=exc.status_code)
    @app.exception_handler(ValueError)
    async def invalid(req,exc):
        return JSONResponse({"error":str(exc)},status_code=400)
    @app.middleware("http")
    async def headers(req,call_next):
        response=await call_next(req)
        response.headers["X-Content-Type-Options"]="nosniff"
        response.headers["Referrer-Policy"]="no-referrer"
        response.headers["Content-Security-Policy"]="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
        if req.url.path.startswith("/api/"):response.headers["Cache-Control"]="no-store"
        return response
    def send_with_cookies(res,data,status=200):
        out=JSONResponse(data,status_code=status)
        for key,value in res.raw_headers:
            if key==b"set-cookie":out.raw_headers.append((key,value))
        return out
    @app.get("/api/health")
    def health():
        return {"status":"ok","storage":"postgresql" if isinstance(store,PostgresStore) else "sqlite","research_ui":(ROOT/"research_frontend"/"dist"/"index.html").is_file(),"email_reports":email_enabled()}
    @app.get("/api/account")
    def account(req:Request):
        res=JSONResponse({});_,name=identity(req,res)
        return send_with_cookies(res,{"username":name,"available":True})
    @app.get("/api/sessions")
    def sessions(req:Request):
        res=JSONResponse({});owner,_=identity(req,res)
        return send_with_cookies(res,store.list_sessions(owner))
    @app.post("/api/sessions",status_code=201)
    async def save(req:Request):
        data=await parse(req)
        def work():
            res=JSONResponse({});owner,_=identity(req,res)
            return send_with_cookies(res,store.save_session(owner,data),201)
        return await run_in_threadpool(work)
    @app.delete("/api/sessions")
    def delete(req:Request):
        check_origin(req)
        res=JSONResponse({});owner,_=identity(req,res);store.delete_sessions(owner)
        return send_with_cookies(res,{"deleted":True})
    async def auth(req,register=False):
        data=await parse(req)
        expected={"username","password","migrate"} if register else {"username","password"}
        if not {"username","password"}<=set(data) or not set(data)<=expected:
            raise HTTPException(400,"Invalid request")
        if not auth_attempt_allowed(req.client.host if req.client else "unknown"):
            raise HTTPException(429,"Too many attempts. Please wait a minute.")
        def work():
            res=JSONResponse({})
            if register:uid,name=store.register(data["username"],data["password"],guest_owner(req,res),data.get("migrate",False))
            else:uid,name=store.verify(data["username"],data["password"])
            store.revoke(req.cookies.get("cl_auth"));set_cookie(res,"cl_auth",store.issue_token(uid),30*86400)
            return send_with_cookies(res,{"username":name},201 if register else 200)
        return await run_in_threadpool(work)
    @app.post("/api/register",status_code=201)
    async def register(req:Request):return await auth(req,True)
    @app.post("/api/login")
    async def login(req:Request):return await auth(req)
    @app.post("/api/logout")
    async def logout(req:Request):
        await parse(req)
        def work():
            store.revoke(req.cookies.get("cl_auth"))
            res=JSONResponse({"signed_out":True});set_cookie(res,"cl_auth","",0);return res
        return await run_in_threadpool(work)
    @app.post("/api/reports/email")
    async def email_report(req:Request):
        data=await parse(req)
        if set(data)!={"email","participant_group","consent"} or data["consent"] is not True:
            raise HTTPException(400,"Confirm your consent before sending")
        if not email_enabled():raise HTTPException(503,"Email service is not configured")
        def work():
            res=JSONResponse({});owner,_=identity(req,res)
            msg=build_message(store.list_sessions(owner),data["email"],os.environ["CL_SMTP_FROM"],data["participant_group"])
            if not allow_delivery(owner):raise HTTPException(429,"Please wait before sending another report")
            try:deliver(msg)
            except Exception as exc:
                # Never log recipient addresses or private report content.
                log.warning("Report email delivery failed (%s)",type(exc).__name__)
                raise HTTPException(502,"Email delivery could not be confirmed. Download your report instead.") from None
            return send_with_cookies(res,{"accepted":True})
        return await run_in_threadpool(work)
    @app.get("/api/research")
    def research():return store.research()
    # Keep the dependency-free main experience, with a separate React data explorer if built.
    dist=ROOT/"research_frontend"/"dist"
    if dist.is_dir():
        app.mount("/research",StaticFiles(directory=dist,html=True),name="research")
    app.mount("/",StaticFiles(directory=ROOT/"static",html=True),name="site")
    return app

# Use: uvicorn backend.main:create_app --factory --host 127.0.0.1
