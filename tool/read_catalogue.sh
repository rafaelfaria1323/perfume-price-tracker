#!/usr/bin/env bash
# Asks the refresh function for a shop's whole list, part by part.
# Usage: REFRESH_SECRET=... tool/read_catalogue.sh <function address> <shop>
set -euo pipefail

from=0
# The longest list has some 12 parts; 20 is there so that a mistake cannot go on
# for ever.
for _ in $(seq 20); do
  answer=$(curl --fail-with-body -sS --max-time 170 \
    -H "x-refresh-secret: $REFRESH_SECRET" -H "content-type: application/json" \
    -d "{\"catalogue\":\"$2\",\"from\":$from}" "$1") || { echo "$answer"; exit 1; }
  echo "$answer"
  from=$(jq -r '.next' <<<"$answer")
  [ "$from" != null ] || exit 0
  [[ $from =~ ^[0-9]+$ ]] || { echo "::error::No place to go on from"; exit 1; }
done
echo "::error::The list did not end"
exit 1
