import http.server
import json
import os
import pathlib
import subprocess
import threading
import unittest

SCRIPT = pathlib.Path(__file__).with_name("check_cloudflare.py")
ACCOUNT = "0123456789abcdef0123456789abcdef"
OTHER = "f" * 32
TOKEN = "cfut_" + "t" * 40
PAGES = f"/accounts/{ACCOUNT}/pages/projects"
USER = "/user/tokens/verify"
OWNED = f"/accounts/{ACCOUNT}/tokens/verify"

REFUSED = (403, {"success": False, "errors": [{"code": 10000, "message": f"no {ACCOUNT}"}]})


def good(result):
    return 200, {"success": True, "result": result}


class Cloudflare(http.server.BaseHTTPRequestHandler):
    answers = {}
    asked = []

    def do_GET(self):
        path = self.path.split("?")[0]
        Cloudflare.asked.append((path, self.headers["Authorization"]))
        status, body = self.answers.get(path, REFUSED)
        self.send_response(status)
        self.end_headers()
        self.wfile.write(body if isinstance(body, bytes) else json.dumps(body).encode())

    def log_message(self, *_):
        pass


class CheckCloudflare(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Cloudflare)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def check(self, code, *words, token=TOKEN, account=ACCOUNT, port=None, answers=None):
        """Runs it; whatever it says, never a value: the log is public."""
        Cloudflare.answers = answers or {}
        Cloudflare.asked = []
        port = port or self.server.server_port
        run = subprocess.run(
            [SCRIPT], capture_output=True, text=True, check=False,
            env={"PATH": os.environ["PATH"], "CLOUDFLARE_API_TOKEN": token,
                 "CLOUDFLARE_ACCOUNT_ID": account, "CLOUDFLARE_API": f"http://127.0.0.1:{port}"})
        said = run.stdout + run.stderr
        self.assertEqual(run.returncode, code, said)
        for word in words:
            self.assertIn(word, said)
        self.assertNotIn("Traceback", said)
        for value in (token.strip(), account.strip(), OTHER):
            if value:
                self.assertNotIn(value, said)
        return said

    def test_pages_answers_so_nothing_else_matters(self):
        self.check(0, answers={PAGES: good([])})
        self.assertEqual(Cloudflare.asked, [(PAGES, f"Bearer {TOKEN}")])
        # The publishing tool leaves a line break at the end out too.
        self.check(0, token=TOKEN + "\n", answers={PAGES: good([])})
        self.assertEqual(Cloudflare.asked, [(PAGES, f"Bearer {TOKEN}")])

    def test_missing(self):
        self.assertNotIn("ACCOUNT_ID", self.check(1, "CLOUDFLARE_API_TOKEN is missing", token=""))
        self.check(1, "CLOUDFLARE_ACCOUNT_ID is missing", account="")
        self.check(1, "TOKEN is missing", "ID is missing", token="", account="")

    def test_what_was_pasted(self):
        self.check(1, "32", account="me@example.com")
        self.check(1, "32", account=ACCOUNT + "\n")
        self.check(1, "same", token=ACCOUNT)
        for token in ("two words", "dots…", "zero\u200bwidth",
                      # The publishing tool would show such a token in its error.
                      "\n" + TOKEN, TOKEN + "\u00a0"):
            self.check(1, "paste", token=token)
        self.assertEqual(Cloudflare.asked, [])

    def test_a_token_that_is_not_one(self):
        self.check(1, "does not know this token", "another account", "403", "10000")

    def test_a_token_that_no_longer_counts(self):
        for status in ("expired", "disabled"):
            said = self.check(1, status, answers={USER: good({"status": status})})
            self.assertNotIn("Edit", said)

    def test_another_account(self):
        self.check(1, "another account", answers={
            USER: good({"status": "active"}), "/accounts": good([{"id": OTHER, "name": OTHER}])})

    def test_an_id_in_capitals(self):
        said = self.check(1, "Edit", account=ACCOUNT.upper(), answers={
            USER: good({"status": "active"}), "/accounts": good([{"id": ACCOUNT}])})
        self.assertNotIn("CLOUDFLARE_ACCOUNT_ID", said)

    def test_no_permission(self):
        active = good({"status": "active"})
        said = self.check(1, "Edit", answers={USER: active, "/accounts": good([{"id": ACCOUNT}])})
        self.assertNotIn("CLOUDFLARE_ACCOUNT_ID", said)
        for listed in (good([]), good(None), REFUSED):
            self.check(1, "Edit", "CLOUDFLARE_ACCOUNT_ID", answers={USER: active, "/accounts": listed})
        self.check(1, "Edit", answers={OWNED: active})

    def test_cloudflare_in_trouble_says_nothing_about_the_secrets(self):
        for answer in ((500, b""), (503, REFUSED[1]), (429, REFUSED[1]), (200, b"<html>"), (200, [])):
            self.check(2, "try again", answers={PAGES: answer})
        self.check(2, "try again", port=1)
        self.check(2, "try again", port="no port")


if __name__ == "__main__":
    unittest.main()
