#!/usr/bin/env bash
# Asks the refresh function for a shop's whole list, part by part.
# Usage: REFRESH_SECRET=... tool/read_catalogue.sh <function address> <shop>
set -euo pipefail

from=0
# The longest list takes some 12 calls, and up to twice as many when its workers
# were used before; 40 is there so that a mistake cannot go on for ever.
tries=0
for _ in $(seq 40); do
  if ! answer=$(curl --fail-with-body -sS --max-time 170 \
    -H "x-refresh-secret: $REFRESH_SECRET" -H "content-type: application/json" \
    -d "{\"catalogue\":\"$2\",\"from\":$from}" "$1"); then
    echo "$answer"
    # Its worker's time was up, begun by another shop's list: once more.
    if [[ $answer == *WORKER_* ]] && [ "$((tries += 1))" = 1 ]; then
      sleep "${WAIT:-30}"
      continue
    fi
    exit 1
  fi
  tries=0
  echo "$answer"
  from=$(jq -r '.next' <<<"$answer")
  [ "$from" != null ] || exit 0
  [[ $from =~ ^[0-9]+$ ]] || { echo "::error::No place to go on from"; exit 1; }
done
echo "::error::The list did not end"
exit 1
