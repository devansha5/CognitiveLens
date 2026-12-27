import unittest, tempfile
from pathlib import Path
import server

class SessionTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.original=server.DB
        server.DB=Path(self.tmp.name)/"sessions.sqlite3"
        self.valid={"experiment":"stroop","trials":[{"condition":"lower","correct":True,"rt_ms":500,"omitted":False},{"condition":"higher","correct":False,"rt_ms":1000,"omitted":False}],"effort":6,"behavior":{"cursor_distance_px":300,"cursor_events":20,"key_intervals":0,"mean_key_interval_ms":0,"key_pause_fraction":0}}
    def tearDown(self):
        server.DB=self.original
        self.tmp.cleanup()
    def test_guest_and_account_isolation(self):
        first=server.save_session(self.valid,"guest:first")
        self.assertEqual(server.list_sessions("guest:second"),[])
        uid,name=server.register_account("test_user","very-long-password","guest:first",True)
        self.assertEqual(server.list_sessions("guest:first"),[])
        self.assertEqual(server.list_sessions("account:"+uid),[first])
        self.assertEqual(server.verify_account("TEST_USER","very-long-password"),(uid,name))
        with self.assertRaises(ValueError):server.verify_account("test_user","incorrect-password")
        token=server.issue_auth(uid)
        self.assertEqual(server.get_auth(token),(uid,name))
        server.revoke_auth(token)
        self.assertIsNone(server.get_auth(token))
        with server.connect() as conn:
            self.assertNotIn("very-long-password",str(conn.execute("SELECT * FROM accounts").fetchall()))
    def test_guest_migration_opt_in(self):
        first=server.save_session(self.valid,"guest:first")
        uid,_=server.register_account("test_user","very-long-password","guest:first",False)
        self.assertEqual(server.list_sessions("guest:first"),[first])
        self.assertEqual(server.list_sessions("account:"+uid),[])
    def test_invalid_credentials(self):
        with self.assertRaises(ValueError):server.register_account("a","weak","guest:first",False)
    def test_roundtrip(self):
        r=server.save_session(self.valid)
        self.assertEqual(server.list_sessions(),[r])
        self.assertIn("id",r)
    def test_participant_code_and_review(self):
        self.valid["participant_id"]="P-ABCDEF12"
        self.valid["ratings_confirmed"]=True
        self.valid["ratings"]={"mental":8,"physical":1,"time":5,"difficulty":4,"effort":6,"frustration":3}
        self.assertEqual(server.save_session(self.valid)["participant_id"],"P-ABCDEF12")
    def test_reject_freetext_participant(self):
        self.valid["participant_id"]="Personal identity"
        with self.assertRaises(ValueError):server.save_session(self.valid)
    def test_confirmation_requires_ratings(self):
        self.valid["ratings_confirmed"]=True
        with self.assertRaises(ValueError):server.save_session(self.valid)
    def test_disallow_raw_data(self):
        self.valid["typed_text"]="private"
        with self.assertRaises(ValueError):server.validate_session(self.valid)
    def test_reject_incomplete_conditions(self):
        self.valid["trials"][1]["condition"]="lower"
        with self.assertRaises(ValueError):server.validate_session(self.valid)
    def test_reject_invalid_time(self):
        self.valid["trials"][0]["rt_ms"]=-5
        with self.assertRaises(ValueError):server.validate_session(self.valid)
    def test_reject_unsupported_task(self):
        self.valid["experiment"]="other"
        with self.assertRaises(ValueError):server.validate_session(self.valid)
    def test_new_ratings_and_heatmaps(self):
        self.valid["experiment"]="search"
        self.valid["ratings"]={"mental":8,"physical":1,"time":5,"difficulty":4,"effort":6,"frustration":2}
        self.valid["pointer_heatmaps"]={"lower":[0]*96,"higher":[1]*96}
        self.assertEqual(server.save_session(self.valid)["pointer_heatmaps"]["higher"],[1]*96)
    def test_heatmap_reject_raw_points(self):
        self.valid["pointer_heatmaps"]={"lower":[{"x":1,"y":2}],"higher":[0]*96}
        with self.assertRaises(ValueError):server.validate_session(self.valid)
    def test_rating_mismatch(self):
        self.valid["ratings"]={"mental":8,"physical":1,"time":5,"difficulty":4,"effort":2,"frustration":2}
        with self.assertRaises(ValueError):server.validate_session(self.valid)
    def test_reject_raw_trial_data(self):
        self.valid["trials"][0]["key"]="secret"
        with self.assertRaises(ValueError):server.validate_session(self.valid)

if __name__=="__main__":unittest.main()
