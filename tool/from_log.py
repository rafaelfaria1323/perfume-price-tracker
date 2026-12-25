#!/usr/bin/env python3
"""Takes the files a hand-started check wrote in its log back out of it.

    gh api repos/OWNER/REPO/actions/jobs/ID/logs | tool/from_log.py DIRECTORY
"""

import base64
import pathlib
import re
import sys


def files(log):
    """The files in a job's log: name -> bytes. Each line starts with a time."""
    found, name, lines = {}, None, []
    for line in log.splitlines():
        text = re.sub(r"^\ufeff?\S+Z ", "", line).strip()
        if begin := re.fullmatch(r"BEGIN-FILE ([\w.-]+)", text):
            name, lines = begin[1], []
        elif text == "END-FILE" and name:
            found[name] = base64.b64decode("".join(lines), validate=True)
            name = None
        elif name:
            lines.append(text)
    return found


if __name__ == "__main__":
    directory = pathlib.Path(sys.argv[1])
    directory.mkdir(parents=True, exist_ok=True)
    for name, content in files(sys.stdin.read()).items():
        (directory / name).write_bytes(content)
        print(f"{name}: {len(content)} bytes")
