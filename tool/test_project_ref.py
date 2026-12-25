import pathlib
import subprocess
import unittest

SCRIPT = pathlib.Path(__file__).with_name("project_ref.sh")


def run(url):
    return subprocess.run([SCRIPT, url], capture_output=True, text=True)


class ProjectRef(unittest.TestCase):
    def test_session_pooler(self):
        host = "@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"
        for url in (f"postgresql://postgres.abcd1234:[YOUR-PASSWORD]{host}",
                    f'"postgres://postgres.abcd1234:x{host}"'):
            self.assertEqual(run(url).stdout.strip(), "abcd1234")

    def test_anything_else_is_refused_without_showing_it(self):
        for url in ("", "postgresql://postgres:hunter2@db.abcd.supabase.co:5432/postgres"):
            result = run(url)
            self.assertEqual(result.returncode, 1)
            self.assertNotIn("hunter2", result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
