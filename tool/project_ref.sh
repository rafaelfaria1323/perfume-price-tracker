#!/usr/bin/env bash
# The Supabase project's reference, from the Session pooler address
# (postgresql://postgres.<reference>:...@...).
set -euo pipefail

ref=$(sed -nE "s|^[\"' ]*postgres(ql)?://postgres\.([a-z0-9]+):.*|\2|p" <<<"${1:-}")
if [ -z "$ref" ]; then
  echo "::error::SUPABASE_DB_URL is not a Session pooler address (docs/hosting.md)" >&2
  exit 1
fi
echo "$ref"
