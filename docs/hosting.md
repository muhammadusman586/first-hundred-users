# Hosting

Prices and limits checked on 23 December 2026. OpenAI usage is extra in every option: by default one visit may spend up to $1, or $0.12 per visitor if that is more.

## How it runs today

**https://first-hundred-users.vercel.app, for $0 a month and no card.** It is closed to strangers until the list in [before-strangers.md](before-strangers.md) is done.

| Part | Where | Notes |
| --- | --- | --- |
| Web app | Vercel, Hobby plan | For [non-commercial, personal use only](https://vercel.com/docs/limits/fair-use-guidelines). |
| Postgres | Neon, Free plan | Holds visits, sealed keys and screenshots. |
| Worker | Your own computer | Visits run only while it is on. Pages and finished results work without it. |

The copy you run locally is separate: its own database, `KEY_SECRET` and worker.

### Who can use it

`ALLOWED_USERS` on Vercel is a list of Clerk user IDs separated by commas. Everyone else can see the landing page and sign in, then gets a "Not open yet" page showing their own ID. If the list is empty, the hosted app lets nobody in. A local copy with an empty list lets in anyone who signs in. Redeploy after changing it.

### The worker

It needs its own checkout and a private env file outside Git, with four values:

- `DATABASE_URL`: Neon's direct address, not the pooled one.
- `KEY_SECRET`: the same value as on Vercel. Keep a copy. Without it, saved keys can't be read.
- `WAKE_URL`: `https://first-hundred-users.vercel.app/wake`
- `CROWD_AT_ONCE`: visitors at the same time.

Leave out `PRACTICE_HOSTS`. The worker refuses to start with it on a hosted database, because it opens private addresses. Leave out `OPENAI_API_KEY` too: each person saves their own key in Settings.

An idle worker reads the `/wake` page every 10 seconds. That page changes when a visit starts, so a visit begins within about 10 seconds and Neon can sleep in between. If no worker is running, the visit page says visitors are offline and the visit waits.

### Closed accounts

Clerk tells the app when an account is deleted, and the app deletes everything that person had. Set it up once:

1. Run `pnpm db:setup` on the hosted database and deploy.
2. In the Clerk Dashboard, open Webhooks and choose Add Endpoint. Use `https://first-hundred-users.vercel.app/api/webhooks` and subscribe to `user.deleted` only.
3. Copy the endpoint's Signing Secret into Vercel as `CLERK_WEBHOOK_SIGNING_SECRET` for Production, then redeploy.
4. Restart the worker on the same version. It removes old screenshots from its own disk within an hour.

If a message is missed, Clerk's sender [tries again for about a day](https://docs.svix.com/retries), and it can be [replayed from the Dashboard](https://clerk.com/docs/guides/development/webhooks/overview) for 7 days. After that, run `pnpm accounts` with the hosted `DATABASE_URL` and `CLERK_SECRET_KEY`. It lists people who are no longer in Clerk and changes nothing. `pnpm accounts user_...` deletes the data of one of them, and refuses if the account is still open.

### Free limits

| Limit | What we expect |
| --- | --- |
| Neon: [100 compute hours a month](https://neon.com/docs/introduction/plans), which is 400 hours awake at the smallest size | An idle worker uses about 15. Each visit adds about 0.04. |
| Neon: 1 GB of storage | About 370 visits of 10 visitors in any 14 days. We measured 1,444 screenshots at 35 MB, about 2.7 MB per visit. The default retention is 14 days. Owners can shorten it to 1 or 7 days. |
| Neon: 5 GB of traffic a month | Not measured. Screenshots being saved and viewed are most of it. |
| Vercel: [1 million requests a month](https://vercel.com/docs/limits) | The idle worker makes about 260,000. |
| Vercel: 360 GB-hours of function memory a month | About 180 hours of open live pages. |
| Vercel: [300 seconds per function](https://vercel.com/docs/functions/limitations) | Live updates close at 280 seconds and the page reconnects by itself. |

### Changing the database

Run `pnpm db:setup` with the direct address before deploying code that needs it, then restart the worker on the same version.

## Other options

| | Your computer | Railway Free | One small server |
| --- | --- | --- | --- |
| Monthly cost | $0 | $0 | [From $4.54 at OVHcloud](https://www.ovhcloud.com/en/vps/) for 2 cores, 4 GB memory, 40 GB disk |
| Card | No | [No](https://docs.railway.com/pricing/free-plan) | Expect to need a card or PayPal |
| Code changes | None | None | None |
| Always on | Only while your computer is | Until the $5 of monthly usage runs out, then it stops | Yes |
| Room for a crowd | Plenty | Very little: 0.5 GB of memory per service | About 6 visitors at once |
| Chromium's sandbox | Yes, once the check in [containers.md](containers.md) passes | Unlikely: [users report it is blocked](https://station.railway.com/questions/chromium-sandbox-blocked-by-linux-user-n-49da4437) and there is no setting for it | Yes, once the check in [containers.md](containers.md) passes |

Measured in our containers: with nothing running, the three parts use about 290 MB together. The worker used about 370 MB with 3 visitors on a Wikipedia page and 600 MB with 6. Heavier websites will need more.

- **Railway** is the only host we found that is free, needs no card and could run the worker without your computer. Memory and the sandbox rule it out for strangers.
- **OVHcloud's** price is its "from" price. Reviews say it needs a 12-month term and is $5.35 month to month, so check at checkout.
- **Hetzner** is the usual cheap choice, but [all its low-cost servers were marked "not available"](https://www.hetzner.com/cloud/cost-optimized/) today.
- **Oracle's** free server is big enough, but it [asks for a card](https://www.oracle.com/cloud/free/faq/) and [may take back idle servers](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm).

## Moving to a server later

1. Install Docker, copy the project, create `.env` and run `docker compose up --build -d`.
2. The app stays private to that server. Reach it from your computer with `ssh -L 3050:127.0.0.1:3050 you@server`.
3. Only after sign-in exists, add a domain and HTTPS in front of it.
4. Back up the database every day to somewhere other than that server.
