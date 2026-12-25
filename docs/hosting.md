# Hosting

Everything runs on free plans. What Rafael does by hand, once.

## 1. Supabase (stage 1)

1. <https://supabase.com/dashboard> > **New project**. Region: a European one.
   Keep the database password somewhere safe: it is used below.
2. **Authentication > Sign In / Providers**: turn **Allow new users to sign
   up** off. This matters: whoever has an account can make the app read the
   shops.
3. **Authentication > Users > Add user**: your own account, "Auto confirm"
   on. Others are added the same way.
4. **Connect** (top of the project) > **Session pooler**: copy the address,
   leaving `[YOUR-PASSWORD]` as it is. Not the "Direct connection": GitHub
   cannot reach that one.
5. <https://supabase.com/dashboard/account/tokens> > **Generate new token**.

## 2. GitHub secrets (stage 1)

In the repository: **Settings > Secrets and variables > Actions > New
repository secret**.

| Name | Value |
|---|---|
| `SUPABASE_DB_URL` | the Session pooler address of step 4 |
| `SUPABASE_DB_PASSWORD` | the database password of step 1 |
| `SUPABASE_ACCESS_TOKEN` | the token of step 5 |
| `REFRESH_SECRET` | any long random text, such as one from a password manager |

Never paste these in a chat, an issue or a file: the repository may be public.

## 3. First run (stage 1)

1. **Actions > Deploy > Run workflow**: creates the tables and the function.
   It also runs by itself on every merge. Without the secrets it deploys
   nothing and says so.
2. **Actions > Catalogue > Run workflow**: reads the shops' lists. Primor
   takes seconds, Perfumes & Companhia about 5 minutes: 21 pages, politely.
   It is done when each answers `"next":null`.

## 4. Cloudflare Pages (stage 2)

Only when there is an app to host. The steps come with it.

## Replacing a secret

Make the new one where the old one came from, replace it in GitHub, then run
**Deploy** again.
