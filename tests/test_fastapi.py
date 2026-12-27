"""Executed when optional FastAPI/httpx dependencies are installed."""
import importlib.util
import tempfile
import unittest
from pathlib import Path
import server

DEPS=all(importlib.util.find_spec(n) for n in ("fastapi","httpx"))
@unittest.skipUnless(DEPS,"FastAPI/httpx not installed in this environment")
class APITests(unittest.TestCase):
    def setUp(self):
        from backend.main import create_app
        from backend.storage import LocalStore
        from fastapi.testclient import TestClient
        self.dir=tempfile.TemporaryDirectory();self.old=server.DB;server.DB=Path(self.dir.name)/"test.sqlite"
        self.app=create_app(LocalStore())
        self.client=TestClient(self.app,base_url="http://localhost")
        self.client.__enter__()
        self.valid={"experiment":"stroop","trials":[{"condition":"lower","correct":True,"rt_ms":500,"omitted":False},{"condition":"higher","correct":True,"rt_ms":700,"omitted":False}],"effort":5,"behavior":{"cursor_distance_px":0,"cursor_events":0,"key_intervals":0,"mean_key_interval_ms":0,"key_pause_fraction":0}}
    def tearDown(self):
        self.client.__exit__(None,None,None);server.DB=self.old;self.dir.cleanup()
    def test_sessions_guest_and_research(self):
        from fastapi.testclient import TestClient
        self.assertEqual(self.client.get("/api/account").status_code,200)
        self.assertEqual(self.client.post("/api/sessions",json=self.valid).status_code,201)
        self.assertEqual(len(self.client.get("/api/sessions").json()),1)
        other=TestClient(self.app,base_url="http://localhost")
        self.assertEqual(other.get("/api/sessions").json(),[])
        from tools.ingest_research import load_data
        self.assertEqual([s["metadata"] for s in self.client.get("/api/research").json()["studies"]],[s["metadata"] for s in load_data()])
    def test_register_migrate_and_signout(self):
        self.client.get("/api/account")
        self.client.post("/api/sessions",json=self.valid)
        self.assertEqual(self.client.post("/api/register",json={"username":"tester123","password":"a-good-test-password","migrate":True}).status_code,201)
        self.assertEqual(len(self.client.get("/api/sessions").json()),1)
        self.client.post("/api/logout",json={})
        self.assertEqual(self.client.get("/api/sessions").json(),[])
    def test_cross_origin_payload_rejected(self):
        self.assertEqual(self.client.post("/api/sessions",json=self.valid,headers={"Origin":"https://untrusted.example"}).status_code,403)
        self.assertEqual(self.client.post("/api/sessions",json={"invalid":True}).status_code,400)
