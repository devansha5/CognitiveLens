import unittest
from backend.email_reports import build_message, valid_recipient
class EmailTests(unittest.TestCase):
    def test_message_contains_attachment_and_scoped_results(self):
        r={"experiment":"stroop","created_at":"2026-01-01T00:00:00Z","effort":5,"trials":[{"condition":"lower","correct":True,"omitted":False,"rt_ms":500},{"condition":"higher","correct":True,"omitted":False,"rt_ms":600}]}
        msg=build_message([r,{**r,"experiment":"typing","participant_id":"P-00000000"}],"test@example.com","sender@example.com")
        self.assertIn("Color Trap",msg.get_body().get_content())
        self.assertNotIn("Typing",msg.get_body().get_content())
        self.assertEqual(list(msg.iter_attachments())[0].get_filename(),"cognitivelens-report.html")
    def test_no_header_injection_or_multiple_recipients(self):
        for bad in ("test@example.com\nBcc: another@example.com","a@b.com,c@d.com",""):
            with self.assertRaises(ValueError):valid_recipient(bad)
