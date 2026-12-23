# Hosting plan

Prices checked on 23 December 2026. OpenAI usage is extra in every option: by default one visit may spend up to $1, or $0.12 per visitor if that is more.

## Recommendation

**Keep it on your own computer with `docker compose up` for now: $0 a month, no card.** Nothing free and card-free runs this app as it is, and it is not safe for strangers yet. When the list in [before-strangers.md](before-strangers.md) is done, move the same containers to one small server for about $5 a month.

## Why not Vercel's free plan

| Part | Problem | What would have to change |
| --- | --- | --- |
| Worker | It runs forever. A function [stops after 300 seconds](https://vercel.com/docs/functions/limitations). | Run the worker somewhere else. |
| Live updates | Each viewer's connection is cut at 300 seconds. The browser reconnects, but every viewer keeps a function open. | Ask for updates every few seconds instead. |
| Screenshots | The disk is [read-only apart from temporary space](https://vercel.com/docs/functions/runtimes) that other functions can't see. | Move them to file storage, such as Cloudflare R2 ([10 GB free](https://developers.cloudflare.com/r2/pricing/)). |
| Postgres | Not included. [Neon's free plan](https://neon.com/docs/introduction/plans) needs no card, but gives 400 hours a month at its smallest size. The worker checks the queue every second, so Neon never sleeps and stops after about 17 days. | Check less often when idle, and use Neon's direct address, because [its pooled one doesn't support LISTEN](https://neon.com/docs/connect/connection-pooling). |

The free plan is also for [non-commercial, personal use only](https://vercel.com/docs/limits/fair-use-guidelines).

## The three options

| | Your computer | Railway Free | One small server |
| --- | --- | --- | --- |
| Monthly cost | $0 | $0 | [From $4.54 at OVHcloud](https://www.ovhcloud.com/en/vps/) for 2 cores, 4 GB memory, 40 GB disk |
| Card | No | [No](https://docs.railway.com/pricing/free-plan) | Expect to need a card or PayPal |
| Code changes | None | Screenshots must move to file storage | None |
| Always on | Only while your computer is | Until the $5 of monthly usage runs out, then it stops | Yes |
| Room for a crowd | Plenty | Very little: 0.5 GB of memory per service | About 6 visitors at once |
| Chromium's sandbox | Yes, once the check in [containers.md](containers.md) passes | Unlikely: [users report it is blocked](https://station.railway.com/questions/chromium-sandbox-blocked-by-linux-user-n-49da4437) and there is no setting for it | Yes, once the check in [containers.md](containers.md) passes |

Measured in our containers: with nothing running, the three parts use about 290 MB together. The worker used about 370 MB with 3 visitors on a Wikipedia page and 600 MB with 6. Heavier websites will need more.

- **Railway** is the only host we found that is free, needs no card and allows a worker that never sleeps. Memory and the sandbox rule it out for strangers.
- **OVHcloud's** price is its "from" price. Reviews say it needs a 12-month term and is $5.35 month to month, so check at checkout.
- **Hetzner** is the usual cheap choice, but [all its low-cost servers were marked "not available"](https://www.hetzner.com/cloud/cost-optimized/) today.
- **Oracle's** free server is big enough, but it [asks for a card](https://www.oracle.com/cloud/free/faq/) and [may take back idle servers](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm).

## Moving to a server later

1. Install Docker, copy the project, create `.env` and run `docker compose up --build -d`.
2. The app stays private to that server. Reach it from your computer with `ssh -L 3050:127.0.0.1:3050 you@server`.
3. Only after sign-in exists, add a domain and HTTPS in front of it.
4. Back up the database every day to somewhere other than that server.
