#!/usr/bin/env bash
# Opens the built app in a real Chrome and checks that it starts: the app, not
# its "could not open" page, gives the page its title and takes the "A abrir…"
# of index.html away.
#   tool/app_smoke.sh app/build/web picture.png
# CHROME names the browser (default google-chrome).
set -euo pipefail

site=$1
picture=$(realpath -m "$2")
port=${PORT:-8123}
python3 -m http.server "$port" --bind 127.0.0.1 --directory "$site" >/dev/null 2>&1 &
server=$!
trap 'kill "$server"' EXIT
for _ in $(seq 50); do
  curl -fsS "http://127.0.0.1:$port/" >/dev/null 2>&1 && break
  sleep 0.1
done

chrome() {
  timeout 90 "${CHROME:-google-chrome}" --headless=new --no-sandbox --window-size=390,844 \
    --virtual-time-budget=30000 "$@" "http://127.0.0.1:$port/" 2>/dev/null
}
page=$(chrome --dump-dom)
chrome --screenshot="$picture"
if ! grep -q '<flutter-view' <<<"$page" ||
  ! grep -q '<title>Preços de perfumes</title>' <<<"$page"; then
  echo "The app did not start:" >&2
elif grep -q 'id="opening"' <<<"$page"; then
  echo "The app started, but its opening text stays:" >&2
else
  echo "The app starts."
  exit 0
fi
sed 's/<style.*<\/style>//' <<<"$page" | cut -c1-300 | tail -40 >&2
exit 1
