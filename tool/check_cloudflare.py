#!/usr/bin/env python3
"""Asks Cloudflare whether the two secrets can publish the app, and says what
is wrong with them. Changes nothing. The log is public: never a value in it.

Usage: CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... tool/check_cloudflare.py
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request


def ask(path, token):
    """(worked, result)"""
    request = urllib.request.Request(
        "https://api.cloudflare.com/client/v4" + path,
        headers={"Authorization": f"Bearer {token}", "User-Agent": "perfume-price-tracker"},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as answer:
            said = json.load(answer)
    except urllib.error.HTTPError as error:
        # Refused is an answer; Cloudflare being down is not.
        if error.code >= 500 or error.code == 429:
            raise
        return False, None
    return said["success"], said["result"]


def problems(token, account, ask):
    if token != token.strip() or re.search(r"\s", token):
        return ["CLOUDFLARE_API_TOKEN has a space or a line break in it: paste it again."]
    if token == account:
        return ["The two secrets are the same: one is the token, the other the account's ID."]
    if not re.fullmatch(r"[0-9a-f]{32}", account):
        return ["CLOUDFLARE_ACCOUNT_ID is not an account ID: that has 32 characters, 0-9 and a-f."]
    if not ask("/user/tokens/verify")[0] and not ask(f"/accounts/{account}/tokens/verify")[0]:
        return ["Cloudflare does not know this token: CLOUDFLARE_API_TOKEN is not a token's value, "
                "or the token was deleted, replaced or has expired."]
    if ask(f"/accounts/{account}/pages/projects")[0]:
        return []
    listed, accounts = ask("/accounts?per_page=50")
    seen = [a["id"] for a in accounts] if listed else []
    if seen and account not in seen:
        return ["The token works, but for another account than CLOUDFLARE_ACCOUNT_ID: "
                "the ID is of something else, or the token is limited to the wrong account."]
    return ["The token works, but has no access to Cloudflare Pages in this account"
            + ("." if seen else ", or CLOUDFLARE_ACCOUNT_ID is not this account's.")
            + " It needs the permission Account, Cloudflare Pages, Edit."]


if __name__ == "__main__":
    token = os.environ["CLOUDFLARE_API_TOKEN"]
    found = problems(token, os.environ["CLOUDFLARE_ACCOUNT_ID"], lambda path: ask(path, token))
    for problem in found:
        print(f"::error::{problem}")
    if not found:
        print("The token and the account's ID work together. Whether the token may also "
              "edit only shows when the app is published.")
    sys.exit(bool(found))
