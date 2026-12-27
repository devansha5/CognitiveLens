"""Opt-in SMTP delivery for a user's own saved profile. No addresses are persisted."""
import html
import os
import re
import smtplib
import ssl
from email.message import EmailMessage
from statistics import median
from threading import Lock
import time

TASK_LABELS={"stroop":"Color Trap · Stroop","nback":"Memory Loop · N-back","switch":"Switch It Up · Task switching","reaction":"Quick Draw · Reaction time","typing":"Focus Mode · Typing","search":"Spot It · Visual search"}
def email_enabled():
    return bool(os.getenv("CL_SMTP_HOST") and os.getenv("CL_SMTP_FROM"))
def valid_recipient(value):
    if not isinstance(value,str) or len(value)>254 or not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+",value):
        raise ValueError("Enter a valid single email address")
    return value
def build_message(records,recipient,sender,profile_group=""):
    valid_recipient(recipient);valid_recipient(sender)
    if not isinstance(profile_group,str) or (profile_group and not re.fullmatch(r"P-[A-F0-9]{8}",profile_group)):
        raise ValueError("Invalid study profile")
    chosen=[r for r in records if (r.get("participant_id") or "")==profile_group and r["experiment"] in TASK_LABELS]
    if not chosen:raise ValueError("Complete an experiment before emailing a report")
    latest={}
    for r in sorted(chosen,key=lambda x:x["created_at"],reverse=True):latest.setdefault(r["experiment"],r)
    lines=["CognitiveLens | Your personal report",f"{len(latest)} of 6 cognitive challenges explored · {len(chosen)} completed sessions",""]
    sections=[]
    for task,r in latest.items():
        label=TASK_LABELS[task]
        parts=[]
        for condition in ("lower","higher"):
            trials=[t for t in r["trials"] if t["condition"]==condition]
            correct=[t["rt_ms"] for t in trials if t["correct"] and not t["omitted"]]
            parts.append(f"{condition.title()} demand: {len(correct)}/{len(trials)} correct; "+(f"median correct response time {median(correct):.0f} ms" if correct else "correct timing unavailable"))
        lines += [label,*parts,f"Self-rated effort: {r['effort']}/10",""]
        sections.append("<section><h2>"+html.escape(label)+"</h2>"+"".join("<p>"+html.escape(t)+"</p>" for t in parts)+f"<p>Self-rated effort: {r['effort']}/10</p></section>")
    caution="These observations describe recorded sessions, not intelligence, personality, learning style, or clinical status. Results across different tasks should not be ranked."
    lines.append(caution)
    document="<!doctype html><html lang='en'><meta charset='utf-8'><title>CognitiveLens report</title><style>body{margin:30px auto;max-width:760px;padding:20px;font:16px/1.6 system-ui;color:#25243d;background:#f6f4ef}header,section{background:#fffefa;padding:20px;border-radius:12px;margin:15px 0;border:1px solid #ddd7cd}h1{font:36px Georgia}h2{font:22px system-ui}footer{font-size:13px}@media print{body{padding:0}section{break-inside:avoid}}</style><header><h1>Your cognitive profile</h1><p>"+html.escape(lines[1])+"</p></header>"+"".join(sections)+"<footer>"+html.escape(caution)+"</footer></html>"
    msg=EmailMessage();msg["Subject"]="Your CognitiveLens report";msg["From"]=sender;msg["To"]=recipient
    msg.set_content("\n".join(lines))
    msg.add_attachment(document.encode("utf-8"),maintype="text",subtype="html",filename="cognitivelens-report.html")
    return msg
_lock=Lock();_last={};_global=[]
def allow_delivery(owner):
    with _lock:
        now=time.monotonic();_global[:]=[x for x in _global if now-x<3600]
        for key,stamp in list(_last.items()):
            if now-stamp>3600:del _last[key]
        if now-_last.get(owner,-100000)<120 or len(_global)>=30:return False
        _last[owner]=now;_global.append(now);return True
def deliver(message):
    if not email_enabled():raise RuntimeError("Email service not configured")
    host=os.environ["CL_SMTP_HOST"];mode=os.getenv("CL_SMTP_MODE","ssl")
    port=int(os.getenv("CL_SMTP_PORT","465" if mode=="ssl" else "587"))
    context=ssl.create_default_context()
    if mode=="ssl":connection=smtplib.SMTP_SSL(host,port,timeout=15,context=context)
    elif mode=="starttls":connection=smtplib.SMTP(host,port,timeout=15)
    else:raise ValueError("Unsupported SMTP TLS mode")
    with connection as client:
        if mode=="starttls":client.ehlo();client.starttls(context=context);client.ehlo()
        username=os.getenv("CL_SMTP_USERNAME")
        if username:client.login(username,os.environ["CL_SMTP_PASSWORD"])
        refused=client.send_message(message)
        if refused:raise RuntimeError("Mail server refused recipient")
