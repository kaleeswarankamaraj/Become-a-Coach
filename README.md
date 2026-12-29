# Be Your Own Coach First

Landing page and registrations for the ₹99 live webinar on Saturday, 9 January 2027. It runs on Vercel.

| Part | Where |
|---|---|
| The page people see | `public/index.html` |
| Saves each registration | `api/register.js`, `lib/register.js` |
| Your private list, at `/admin` | `api/admin.js`, `lib/admin.js` |
| Database | Postgres (Neon, added inside Vercel). The tables are created on first use. |

## Put it online

1. In Vercel, choose **Add New > Project** and import this repository. Leave every setting as it is.
2. Under **Environment Variables**, add `ADMIN_PASSWORD` with a password of at least 12 characters. Press **Deploy**.
3. In the project, open **Storage**, create a **Neon** Postgres database in **Singapore**, and connect it to the project. This sets `DATABASE_URL`.
4. Open **Deployments** and **Redeploy** the latest one, so it picks up the database.
5. Register once on the page, then open `/admin` and check that the entry is there.

Vercel's free Hobby plan is for personal or non-commercial use, so a paid webinar needs the Pro plan.

## Change the details

`SETTINGS`, near the end of `public/index.html`, holds everything that changes:

- `time`, `language`, `refund`, `calendar`: sample details until the real ones are confirmed
- `paymentLink`: the ₹99 payment page; while empty, people pay through WhatsApp
- `saveTo`: where registrations are sent; if you empty it, the form becomes a preview and saves nothing
- `sample`: set to `false` when the details are final, and delete the `noindex` line near the top

## Good to know

- A payment does not mark anyone as paid by itself. Press **Mark paid** in the list once the money arrives.
- The same phone number updates its earlier entry, until it is marked paid.
- Changing `ADMIN_PASSWORD` and redeploying logs everyone out.
- This repository is public. Passwords and registrations live only in Vercel, never here.

## Run it on your computer

Copy `.env.example` to `.env`, fill it in, then run `npm install` and `npm run dev`. To run the tests, set `TEST_DATABASE_URL` to an empty Postgres database and run `npm test`.
