"""read_catalogue.sh against a stand-in for curl."""
import os
import pathlib
import subprocess
import tempfile
import re
import unittest

SCRIPT = pathlib.Path(__file__).with_name("read_catalogue.sh")
CURL = """#!/usr/bin/env bash
echo "$*" >> asked
line=$(sed -n "$(wc -l < asked)p" answers)
echo "${line#* }"
[ "${line%% *}" = 200 ] || { echo "curl: (22) error: ${line%% *}" >&2; exit 22; }
"""


def read(*answers):
    """The exit status, and from where each part was asked."""
    with tempfile.TemporaryDirectory() as folder:
        path = pathlib.Path(folder)
        (path / "curl").write_text(CURL)
        (path / "curl").chmod(0o755)
        (path / "answers").write_text("\n".join(answers) + "\n")
        done = subprocess.run(
            [SCRIPT, "https://x.test", "acque"], cwd=folder, capture_output=True,
            env={**os.environ, "PATH": f"{folder}:{os.environ['PATH']}",
                 "REFRESH_SECRET": "s", "WAIT": "0"}, timeout=20)
        asked = (path / "asked").read_text().splitlines()
        return done.returncode, [a.split('"from":')[1].split("}")[0] for a in asked]


class ReadCatalogue(unittest.TestCase):
    def test_goes_on_until_the_end(self):
        self.assertEqual(read('200 {"next":3}', '200 {"next":null}'), (0, ["0", "3"]))

    def test_a_part_cut_off_is_asked_for_once_more(self):
        cut = '546 {"code":"WORKER_RESOURCE_LIMIT"}'
        self.assertEqual(
            read('200 {"next":3}', cut, '200 {"next":null}'), (0, ["0", "3", "3"]))
        self.assertEqual(read(cut, cut)[0], 1)

    def test_any_other_failure_ends_it(self):
        self.assertEqual(read('500 {"error":"failed"}'), (1, ["0"]))


class Workflow(unittest.TestCase):
    """catalogue.yml reads one shop, chosen by hand: a new shop must not cost
    the others' requests."""

    ROOT = pathlib.Path(__file__).resolve().parent.parent
    TEXT = (ROOT / ".github/workflows/catalogue.yml").read_text()

    def test_offers_every_shop(self):
        handler = (self.ROOT / "supabase/functions/refresh/handler.ts").read_text()
        shops = re.search(r"SHOPS[^[]*\[([^]]*)\]", handler)[1]
        self.assertEqual(
            re.findall(r"^          - (\w+)$", self.TEXT, re.M),
            re.findall(r'"(\w+)"', shops),
        )

    def test_reads_only_the_chosen_one(self):
        self.assertNotIn("matrix", self.TEXT)
        self.assertEqual(self.TEXT.count("read_catalogue.sh"), 1)
        self.assertIn("SHOP: ${{ inputs.shop }}", self.TEXT)


if __name__ == "__main__":
    unittest.main()
