#!/usr/bin/env python3
"""Asks Cloudflare whether the two secrets can publish the app, and says what
is wrong with them. Changes nothing. The log is public: never a value in it.
Ends with 1 when they are wrong, with 2 when Cloudflare could not say.

Usage: CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... tool/check_cloudflare.py
"""
import http.client
import json
import os
import re
import sys
import urllib.error
import urllib.request

API = os.environ.get("CLOUDFLARE_API", "https://api.cloudflare.com/client/v4")
EDIT = ("My Profile > API Tokens > the token > Edit: the permission Account, Cloudflare Pages, "
        "Edit, and this account under Account Resources")


class NoAnswer(Exception):
    pass


def ask(path, token):
    """(result or None when refused, why it was refused)"""
    try:
        request = urllib.request.Request(API + path, headers={
            "Authorization": f"Bearer {token}", "User-Agent": "perfume-price-tracker"})
        try:
            with urllib.request.urlopen(request, timeout=30) as answer:
                status, said = answer.status, json.load(answer)
        except urllib.error.HTTPError as error:
            status = error.code
            if status >= 500 or status == 429:
                raise NoAnswer from None
            said = json.load(error)
        if said["success"]:
            return said["result"] or [], ""
        codes = [str(int(e["code"])) for e in said["errors"]]
        return None, f" (HTTP {status}, code {', '.join(codes)})"
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError):
        raise NoAnswer from None


def problems(token, account):
    missing = [name for name, value in (
        ("CLOUDFLARE_API_TOKEN", token), ("CLOUDFLARE_ACCOUNT_ID", account)) if not value]
    if missing:
        return [f"{name} is missing." for name in missing]
    if not re.fullmatch(r"[!-~]+", token):
        return ["CLOUDFLARE_API_TOKEN has a space or an odd character in it: copy and paste it again."]
    if token == account:
        return ["The two secrets are the same: one is the token, the other the account's ID."]
    if not re.fullmatch(r"[0-9a-fA-F]{32}", account):
        return ["CLOUDFLARE_ACCOUNT_ID is not an account ID: that has 32 characters, 0-9 and a-f, "
                "and nothing after them."]

    projects, why = ask(f"/accounts/{account}/pages/projects", token)
    if projects is not None:
        return []
    known = ask("/user/tokens/verify", token)[0] or ask(f"/accounts/{account}/tokens/verify", token)[0]
    if not known:
        return [f"Cloudflare does not know this token{why}. CLOUDFLARE_API_TOKEN is not a token's "
                "value, or the token was deleted or replaced, or it belongs to another account than "
                "CLOUDFLARE_ACCOUNT_ID."]
    if known["status"] in ("disabled", "expired"):
        return [f"The token is {known['status']}: make a new one."]
    seen = [a["id"].lower() for a in ask("/accounts?per_page=50", token)[0] or []]
    if account.lower() in seen:
        return [f"The token may not use Cloudflare Pages in this account{why}. {EDIT}."]
    if seen:
        return ["The token is for another account than CLOUDFLARE_ACCOUNT_ID. The ID is the one in "
                "dash.cloudflare.com/<ID> once the account is open (a zone's ID looks the same)."]
    return [f"The token exists, but may not use Cloudflare Pages in the account of "
            f"CLOUDFLARE_ACCOUNT_ID{why}. Check both. The token: {EDIT}. The ID: the one in "
            "dash.cloudflare.com/<ID> once the account is open (a zone's ID looks the same)."]


def main():
    try:
        # The publishing tool leaves out a line break at the end, and only there.
        found = problems(os.environ.get("CLOUDFLARE_API_TOKEN", "").rstrip(" \t\r\n"),
                         os.environ.get("CLOUDFLARE_ACCOUNT_ID", ""))
    except (NoAnswer, KeyError, TypeError, AttributeError):
        print("::warning::Cloudflare did not answer properly, so its secrets were not checked: "
              "try again later.")
        return 2
    for problem in found:
        print(f"::error::{problem}")
    if not found:
        print("The token and the account's ID work together. Whether the token may also edit "
              "only shows when the app is published.")
    return bool(found)


if __name__ == "__main__":
    sys.exit(main())
