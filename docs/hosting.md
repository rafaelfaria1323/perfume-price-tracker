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
2. **Actions > Catalogue > Run workflow**, then choose a shop: reads that shop's
   list, and no other's. Once for each shop on a new installation; later only
   for a new shop that should not wait for its day (5), or one whose list
   failed, since every list is read once a week by itself. Primor takes
   seconds, Acque Profumeria about 1 minute (7 pages), Che Profumo about 2
   (18 pages), Perfumes & Companhia about 5 (21 pages), My Origines about 20
   (118 pages), Liberty Niche Boutique about 12 (some 100 pages), Scentamor
   under 1 (7 pages), ParfumGroup about 2 (13 pages), Parfumdreams about 15
   (113 pages), Newscent about 1 (5 pages), Arabic Parfums about 3 (fewer
   than 20 pages), Perfume's Club about 30 (some 225 pages), Douglas about 3
   (some 23 pages), Druni, easyCosmetic, Tendance Parfums, Beauty The Shop
   and Incenza seconds (one page each, Incenza two), politely. It is done when it answers
   `"next":null`.

## 4. Cloudflare Pages (stage 2)

The same Cloudflare account as another project will do.

1. <https://dash.cloudflare.com> > **Workers & Pages**: copy the **Account ID**
   (right-hand column).
2. **My Profile > API Tokens > Create Token > Create Custom Token**:
   permission *Account, Cloudflare Pages, Edit*, limited to that account.
3. Two more GitHub secrets, as in step 2 above: `CLOUDFLARE_ACCOUNT_ID` and
   `CLOUDFLARE_API_TOKEN`.
4. **Actions > Cloudflare check > Run workflow** says in a few seconds whether
   the two secrets work, and if not, what is wrong with them.
5. **Actions > Deploy > Run workflow**. The log of its last step gives the
   address: <https://perfume-price-tracker-bnf.pages.dev>. Every merge
   publishes the app again.

On the phone, "Add to home screen" in the browser's menu makes it an app.

The project's address and its publishable key are in `app/env/web.json`. They
are public: every visitor's browser sends them. What protects the data is that
only accounts you add can sign in, and what the database lets them do.

## 5. Schedules and notifications (stage 3)

Nothing to do by hand: Deploy puts what they need in the database's Vault,
including the key pair for notifications, which it makes once.

| When (UTC) | What |
|---|---|
| every day, 05:00 to 07:50 | the followed perfumes' prices |
| every day, 08:05 | the alerts, and from 08:10 their notifications |
| Mondays, 02:00 | Incenza's list |
| Mondays, 03:00 | Primor's list |
| Mondays, 04:00 | Parfumdreams' lists |
| Tuesdays, 02:00 | Druni's list |
| Tuesdays, 03:00 | Acque Profumeria's list |
| Tuesdays, 04:00 | Douglas's list |
| Wednesdays, 02:00 | easyCosmetic's list |
| Wednesdays, 03:00 | Perfumes & Companhia's list |
| Wednesdays, 04:00 | Newscent's list |
| Thursdays, 00:00 | Perfume's Club's houses |
| Thursdays, 03:00 | Liberty Niche Boutique's list |
| Fridays, 02:00 | Tendance Parfums' list |
| Fridays, 03:00 | Che Profumo's list |
| Fridays, 04:00 | Arabic Parfums' list |
| Saturdays, 02:00 | Beauty The Shop's list |
| Saturdays, 03:00 | My Origines' lists |
| Sundays, 03:00 | Scentamor's list |
| Sundays, 04:00 | ParfumGroup's list |

**Integrations > Cron** in Supabase shows whether each one ran. On an iPhone,
notifications work only in the app added to the home screen. **Alertas > Enviar
teste** in the app sends one to the phone it is pressed on.

## Replacing a secret

Make the new one where the old one came from, replace it in GitHub, then run
**Deploy** again.
