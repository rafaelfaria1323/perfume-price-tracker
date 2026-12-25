import base64
import unittest

import from_log


class FromLog(unittest.TestCase):
    def test_files_come_out_as_they_went_in(self):
        content = bytes(range(256)) * 8
        text = base64.b64encode(content).decode()
        lines = ["echo BEGIN-FILE x", "BEGIN-FILE a_1.png"]
        lines += [text[i : i + 1000] for i in range(0, len(text), 1000)]
        lines += ["END-FILE", "END-FILE", "after"]
        log = "\n".join(f"2026-12-25T18:46:19.1234567Z {line}" for line in lines)
        self.assertEqual(from_log.files("\ufeff" + log), {"a_1.png": content})


if __name__ == "__main__":
    unittest.main()
