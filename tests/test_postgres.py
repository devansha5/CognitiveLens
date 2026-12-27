"""Opt-in PostgreSQL integration test for a dedicated CI/test database."""
import os
import unittest
import uuid

@unittest.skipUnless(os.getenv("CL_TEST_DATABASE_URL"),"Dedicated PostgreSQL test database not configured")
class PostgresTests(unittest.TestCase):
    def test_normalized_store_and_idempotent_ingestion(self):
        from backend.storage import PostgresStore
        s=PostgresStore(os.environ["CL_TEST_DATABASE_URL"])
        with s.connect() as db:
            self.assertEqual(db.execute("SELECT current_database()").fetchone()[0],"cognitivelens_test",
                             "Use a disposable cognitivelens_test database only")
        s.initialize();s.initialize()
        from tools.ingest_research import load_data
        self.assertEqual(sum(x["metadata"]["observation_count"] for x in s.research()["studies"]),sum(x["metadata"]["observation_count"] for x in load_data()))
        owner="guest:"+uuid.uuid4().hex;other="guest:"+uuid.uuid4().hex
        payload={"experiment":"stroop","trials":[{"condition":"lower","correct":True,"rt_ms":450,"omitted":False},{"condition":"higher","correct":True,"rt_ms":680,"omitted":False}],"effort":5,"behavior":{"cursor_distance_px":0,"cursor_events":0,"key_intervals":0,"mean_key_interval_ms":0,"key_pause_fraction":0}}
        try:
            record=s.save_session(owner,payload)
            self.assertEqual(s.list_sessions(owner),[record])
            self.assertEqual(s.list_sessions(other),[])
            with s.connect() as db:self.assertEqual(db.execute("SELECT count(*) FROM experiment_trials WHERE session_id=%s",(record["id"],)).fetchone()[0],2)
        finally:s.delete_sessions(owner)
        self.assertEqual(s.list_sessions(owner),[])
