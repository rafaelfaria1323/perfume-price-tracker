#!/usr/bin/env bash
# save_vault.sh against the database db_test.sh leaves behind: what it keeps,
# what a second deploy changes, and that an error shows no key.
set -euo pipefail

db=${DB_TEST_NAME:-ppt_test}
root=$(cd "$(dirname "$0")/.." && pwd)
query() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" -Atc "$1"; }
save() { PROJECT_URL=https://x.supabase.co REFRESH_SECRET=$1 "$root/tool/save_vault.sh" "dbname=$db" 2>&1; }
secret() { query "select decrypted_secret from vault.decrypted_secrets where name = '$1'"; }
fail() { echo "FAIL save_vault.sh: $1"; exit 1; }
clean() {
  query "alter table vault.secrets drop constraint if exists refused; delete from vault.secrets"
}
trap clean EXIT

clean
save "it's \"one\"\\" >/dev/null
public=$(secret vapid_public_key)
private=$(secret vapid_private_key)
[ "$(secret refresh_secret)" = "it's \"one\"\\" ] || fail "the secret was changed on the way"
[ "$(secret project_url)" = https://x.supabase.co ] || fail "no address"
[[ ${#public} = 87 && ${#private} = 43 ]] || fail "not a pair of keys"

save two >/dev/null
[ "$(secret refresh_secret)" = two ] || fail "a new secret was not kept"
[ "$(secret vapid_private_key)" = "$private" ] || fail "new keys silence every device"

query "delete from vault.secrets;
  alter table vault.secrets add constraint refused check (name <> 'vapid_private_key')"
if said=$(GITHUB_ACTIONS='' save three); then fail "an error went unnoticed"; fi
[ "$(query 'select count(*) from vault.secrets')" = 0 ] || fail "half was kept"
[[ $said = *refused* && $said != *"Failing row"* ]] || fail "the error shows its row"
echo "ok   save_vault.sh"
