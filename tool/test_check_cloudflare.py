import unittest

from check_cloudflare import problems

ACCOUNT = "0123456789abcdef0123456789abcdef"
TOKEN = "t" * 40


def cloudflare(user=True, owned=False, sees=(ACCOUNT,), pages=True):
    """Answers as Cloudflare does: (worked, result)."""
    answers = {
        "/user/tokens/verify": (user, {"status": "active"}),
        f"/accounts/{ACCOUNT}/tokens/verify": (owned, {"status": "active"}),
        "/accounts?per_page=50": (True, [{"id": i} for i in sees]),
        f"/accounts/{ACCOUNT}/pages/projects": (pages, []),
    }
    return lambda path: answers[path]


class CheckCloudflare(unittest.TestCase):
    def said(self, token=TOKEN, account=ACCOUNT, **answers):
        return " ".join(problems(token, account, cloudflare(**answers)))

    def test_all_good(self):
        self.assertEqual(self.said(), "")
        self.assertEqual(self.said(user=False, owned=True), "", "a token of the account")

    def test_what_was_pasted(self):
        self.assertIn("32", self.said(account="me@example.com"))
        self.assertIn("space", self.said(token=TOKEN + "\n"))
        self.assertIn("same", self.said(token=ACCOUNT))

    def test_a_token_that_is_not_one(self):
        self.assertIn("does not know this token", self.said(user=False))

    def test_another_account(self):
        said = self.said(sees=("f" * 32,), pages=False)
        self.assertIn("CLOUDFLARE_ACCOUNT_ID", said)
        self.assertNotIn("f" * 32, said, "the log is public")

    def test_no_permission(self):
        for sees in ((), (ACCOUNT,)):
            self.assertIn("Cloudflare Pages", self.said(sees=sees, pages=False))

    def test_says_no_secret(self):
        said = self.said(token="secret token", account="secret account")
        self.assertNotIn("secret token", said)
        self.assertNotIn("secret account", said)


if __name__ == "__main__":
    unittest.main()
