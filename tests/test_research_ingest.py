import hashlib
import json
import shutil
import tempfile
import unittest
from pathlib import Path
from tools.ingest_research import load_data, study_stats, write_snapshot
from backend.storage import LocalStore
import server

ROOT=Path(__file__).resolve().parents[1]
class ResearchTests(unittest.TestCase):
    def test_normalized_studies_and_measure_units(self):
        s=load_data()
        optional=(ROOT/"references"/"sleepstudy.csv").exists()
        self.assertEqual([x["metadata"]["observation_count"] for x in s],[262,180] if optional else [262])
        self.assertEqual([x["metadata"]["participant_count"] for x in s],[131,18] if optional else [131])
        self.assertEqual({r["unit"] for r in s[0]["observations"]},{"s"})
        self.assertEqual(len({(r["subject"],r["condition"]) for r in s[0]["observations"]}),262)
        self.assertAlmostEqual(study_stats(s[0])["mean_paired_difference_s"],7.902786259541985,places=9)
        self.assertEqual(study_stats(s[0])["positive_differences"],127)
        if optional:
            self.assertEqual({r["unit"] for r in s[1]["observations"]},{"ms"})
            self.assertEqual(len({(r["subject"],r["day"]) for r in s[1]["observations"]}),180)
            self.assertAlmostEqual(study_stats(s[1])["mean_day9_minus_day2_ms"],85.4893222222222,places=8)
    def test_generated_snapshot_matches_source(self):
        regenerated=load_data()
        saved=json.loads((ROOT/"static"/"research-data.json").read_text())
        self.assertEqual(saved["studies"],regenerated)
        self.assertEqual(saved["summary"],{s["metadata"]["id"]:study_stats(s) for s in regenerated})
        self.assertTrue(all(len(s["metadata"]["sha256"])==64 for s in regenerated))
    def test_invalid_and_duplicate_rows_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)
            for f in ("datasets.json","lakens-stroop.csv"):shutil.copy(ROOT/"references"/f,p/f)
            csv_path=p/"lakens-stroop.csv"
            rows=csv_path.read_text().splitlines()
            rows[2]=rows[1]
            csv_path.write_text("\n".join(rows)+"\n")
            with self.assertRaisesRegex(ValueError,"checksum"):load_data(p)
            manifest=json.loads((p/"datasets.json").read_text())
            manifest[0]["expected_sha256"]=hashlib.sha256(csv_path.read_bytes()).hexdigest()
            (p/"datasets.json").write_text(json.dumps(manifest))
            with self.assertRaisesRegex(ValueError,"Duplicate participant"):load_data(p)
    def test_optional_dataset_absence(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)
            for f in ("datasets.json","lakens-stroop.csv"):shutil.copy(ROOT/"references"/f,p/f)
            self.assertEqual([x["metadata"]["id"] for x in load_data(p)],["lakens-stroop"])
    def test_local_adapter_isolated(self):
        with tempfile.TemporaryDirectory() as d:
            saved=server.DB;server.DB=Path(d)/"test.sqlite"
            try:
                st=LocalStore();st.initialize()
                self.assertEqual(st.list_sessions("guest:one"),[])
                self.assertEqual(len(st.research()["studies"]),len(load_data()))
                uid,name=st.register("example_user","a-test-password","guest:one",False)
                self.assertEqual(st.verify("example_user","a-test-password"),(uid,name))
                tok=st.issue_token(uid)
                self.assertEqual(st.authenticate(tok),(uid,name))
                st.revoke(tok);self.assertIsNone(st.authenticate(tok))
            finally:server.DB=saved
if __name__=="__main__":unittest.main()
