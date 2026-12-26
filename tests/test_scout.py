"""Offline tests. Use a temporary database and synthetic job and email fixtures."""
import sys
import tempfile
import unittest
import zipfile
from datetime import date
from pathlib import Path
from unittest.mock import patch

import confirmations
import feeds
import scout


def job(number=42):
    return feeds.job("li", "Data Analyst", "Northwind", "Boston, MA",
                     f"https://www.linkedin.com/jobs/view/{number}/")


def receipt(**changes):
    message = dict(day=date.today().isoformat(), key="receipt-one",
                   subject="Thank you for applying to Northwind",
                   body="We received your application for Data Analyst.",
                   sender="careers@northwind.example")
    return {**message, **changes}


class MatchingTests(unittest.TestCase):
    def test_board_ids_ignore_tracking(self):
        url = "https://www.linkedin.com/comm/jobs/view/42/?trk=abc"
        self.assertEqual(feeds.identity(url), feeds.identity(job()["url"]))
        self.assertFalse(feeds.valid("javascript:void(0)"))

    def test_internship_filter(self):
        preferences = dict(feeds.DEFAULT, roles="Analyst", levels=["Internship"])
        self.assertIsNone(feeds.score(dict(job(), level="Senior"), preferences))
        self.assertTrue(feeds.score(dict(job(), level="Internship"), preferences))

    def test_rejections_and_reminders_are_not_receipts(self):
        for text in ("Unfortunately, we selected other candidates.", "Finish your application."):
            self.assertIsNone(confirmations.parse(receipt(body=text)))

    def test_unique_matches_only(self):
        email = confirmations.parse(receipt())
        self.assertEqual(confirmations.match(email, {"a": job()})[0], "a")
        self.assertIsNone(confirmations.match(email, {"a": job(), "b": job(43)})[0])
        mismatch = confirmations.parse(receipt(sender="jobs@northwind.other.example"))
        self.assertIsNone(confirmations.match(mismatch, {"a": job()})[0])

    def test_ignore_recommended_job_links(self):
        body = "Data Analyst " + job()["url"] + " Similar jobs " + job(43)["url"]
        email = confirmations.parse(receipt(body=body))
        self.assertEqual(confirmations.match(email, {"a": job(), "b": job(43)})[0], "a")

    def test_pdf_reader_is_intact(self):
        with zipfile.ZipFile(scout.HERE / "pdf-reader.zip") as reader:
            self.assertIsNone(reader.testzip())
            self.assertIn("pypdf/__init__.py", reader.namelist())
            self.assertTrue(any(name.endswith("/licenses/LICENSE") for name in reader.namelist()))


class StorageTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        data = patch.object(scout, "DATA", Path(temp.name))
        data.start()
        self.addCleanup(data.stop)
        scout.init()
        scout.api("/api/add", {"jobs": [job()]})
        self.key = scout.state()["jobs"][0]["id"]

    def test_review_is_not_submission(self):
        for stage in ("preparing", "review"):
            scout.api("/api/stage", {"id": self.key, "stage": stage})
        saved = scout.state()["jobs"][0]
        self.assertEqual((saved["status"], saved["stage"]), ("saved", "review"))

    def test_repeat_import_does_not_erase_history(self):
        scout.api("/api/record", dict(id=self.key, day=date.today().isoformat(),
                                      notes="Follow up", stage="interview"))
        scout.api("/api/add", {"jobs": [dict(job(), title="Updated title")]})
        scout.init()
        jobs = scout.state()["jobs"]
        self.assertEqual(len(jobs), 1)
        self.assertEqual((jobs[0]["title"], jobs[0]["stage"], jobs[0]["notes"]),
                         ("Data Analyst", "interview", "Follow up"))

    def test_receipts_are_opt_in_and_undo_survives_resync(self):
        with scout.db() as db:
            scout.put(db, "mail_li", {"address": "test@example.org"})
        with patch("alert_mail.fetch", return_value=([receipt()], False)) as read:
            scout.check_confirmations("li")
            read.assert_not_called()
            scout.check_confirmations("li", "enable")
            self.assertEqual(scout.state()["jobs"][0]["via"], "Gmail")
            scout.api("/api/record", dict(id=self.key, remove=True))
            scout.check_confirmations("li", "check")
            self.assertEqual(scout.state()["jobs"][0]["status"], "inbox")

    @unittest.skipUnless(sys.platform == "win32", "Windows account protection")
    def test_answers_are_protected(self):
        answer = "Example project summary"
        scout.api("/api/answers", dict(save=True, approved=True, question="Describe a project", answer=answer))
        self.assertNotIn(answer.encode(), (scout.DATA / "scout.db").read_bytes())
        self.assertEqual(scout.api("/api/answers", {})[0]["answer"], answer)


if __name__ == "__main__":
    unittest.main()
