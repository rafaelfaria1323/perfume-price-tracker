#!/usr/bin/env bash
# Puts what the schedules need in the database's Vault: the project's address
# and the secret its functions ask for, as they are now, and once a key pair
# for notifications (a new pair would silence every device).
#   PROJECT_URL=... REFRESH_SECRET=... tool/save_vault.sh DB_URL
set -euo pipefail

url=${1:?usage: save_vault.sh DB_URL}
: "${PROJECT_URL:?}" "${REFRESH_SECRET:?}"
VAPID=$(node -e '
  const pair = require("crypto").createECDH("prime256v1");
  const open = pair.generateKeys("base64url");
  // Always 32 bytes, also when the first ones are zero.
  const secret = Buffer.from(pair.getPrivateKey("hex").padStart(64, "0"), "hex");
  console.log(open + " " + secret.toString("base64url"));
')
# The log of a public repository is public. (REFRESH_SECRET is a GitHub secret,
# hidden already.)
[ -z "${GITHUB_ACTIONS:-}" ] || echo "::add-mask::${VAPID#* }"
export PROJECT_URL REFRESH_SECRET VAPID_PUBLIC=${VAPID% *} VAPID_PRIVATE=${VAPID#* }

# \getenv: on the command line they could be read by others on the machine.
psql "$url" -X -q -v ON_ERROR_STOP=1 -o /dev/null --single-transaction <<'SQL'
-- An error in full shows the row it was about.
\set VERBOSITY terse
\getenv project_url PROJECT_URL
\getenv refresh_secret REFRESH_SECRET
\getenv vapid_public VAPID_PUBLIC
\getenv vapid_private VAPID_PRIVATE
select vault.update_secret(s.id, w.secret)
  from (values ('project_url', :'project_url'), ('refresh_secret', :'refresh_secret')) w(name, secret)
  join vault.decrypted_secrets s on s.name = w.name and s.decrypted_secret <> w.secret;
select vault.create_secret(w.secret, w.name)
  from (values ('project_url', :'project_url'), ('refresh_secret', :'refresh_secret')) w(name, secret)
  where not exists (select from vault.secrets s where s.name = w.name);
select vault.create_secret(w.secret, w.name)
  from (values ('vapid_public_key', :'vapid_public'), ('vapid_private_key', :'vapid_private')) w(name, secret)
  where not exists (select from vault.secrets s where s.name in ('vapid_public_key', 'vapid_private_key'));
SQL
echo "Vault is up to date."
