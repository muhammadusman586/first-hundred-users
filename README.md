# First Hundred Users

Send a crowd of AI visitors to your website and see where they get stuck.

Each visitor is a different person with real limits, not just a different prompt:

- **Weak eyesight:** their screenshots are blurred, and small or pale text is withheld.
- **Keyboard only:** controls the keyboard can't reach can't be used.
- **Slow connection:** the network is throttled.
- **Phones:** small touch screens, where covered buttons stay covered.
- **Little time:** each person has a limited number of steps and leaves when their patience runs out.

You watch them move through your pages, then get a list of problems. Every problem links to the recorded steps that show it.

## Run it

You need Node 22+, pnpm, PostgreSQL and an OpenAI API key.

```bash
createdb first_hundred_users
cp .env.example .env.local
pnpm install
pnpm exec playwright install chromium
pnpm db:setup
pnpm dev
```

Generate `KEY_SECRET` with `openssl rand -hex 32` and set the same private value for the web app and worker in `.env.local`. Keep it backed up. Changing it makes saved keys unreadable. Add your own OpenAI key in Settings. Only the separate scoring script uses `OPENAI_API_KEY`.

 For sign-in, use this project's own Clerk application. Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` before starting Next.js. For local development without an account, run `pnpm dlx clerk@latest init --accountless --no-skills` before `pnpm dev`. Review the resulting diff and remove any extra ClerkProvider the CLI adds to src/app/layout.tsx. The sign-in pages and dashboard already include it. Keep `.env.local` and `.clerk/` private.

Open http://127.0.0.1:3050/app and sign in to start a visit. The landing page at `/` stays public.

When upgrading, run `pnpm db:setup` on the intended database, then restart the web app and worker. Existing visits stay hidden until you run `pnpm claim user_...` with the verified Clerk user ID. This assigns **all** unowned visits to one account. It leaves previously assigned visits alone.

## Verify a website

Fill in New visit and press Send. If the page redirects to a different website, choose **Use this address** to update the website and keep the rest of the draft. Press Send again to check the destination. If proof is needed, choose one option.

- Choose **Download file** and put the text file at `/.well-known/first-hundred-users.txt` on that website. Serve it directly without redirects. Use this option for IP addresses.
- Add a DNS TXT record with the name and value shown. DNS changes can take time.

Press Check website, then Send. Leave the code in place. Each new visit, repeat and retry checks it again. The code covers all paths on the exact protocol, host and port. A different account, subdomain, parent domain or port needs its own code. Only ports 80 and 443 are allowed. Changing `KEY_SECRET` changes all codes.

Hosted copies always require proof. On a local copy only, the exact hosts and ports in `PRACTICE_HOSTS` are exempt. Keep this list limited to trusted fixtures. To try it without a website of your own, set `PRACTICE_HOSTS=127.0.0.1:3061` before starting the app and worker, run `pnpm practice-site` and send visitors to `http://127.0.0.1:3061`, a mango shop with ten planted problems.

## How it works

1. The web app (Next.js) saves a visit and its crowd in Postgres.
2. Workers claim visitors from a queue in Postgres. Run as many workers as you like. If one crashes, its visitors are picked up by another.
3. Each visitor gets their own browser. The AI sees a screenshot, says what the person thinks and picks one action, until they succeed or leave.
4. A separate check decides whether they really got there.
5. Their snags are grouped into problems. Counts come from the recordings, not from the AI.

Visitor traffic goes through a filter that refuses private network addresses. Unless you allow it, visitors stop before sending a form.

## Score

`pnpm score 10` sends ten visitors to the shop with planted problems and ten to the same shop without them, then reports what was found, missed and wrongly reported.

`pnpm test` runs the automated tests. They need a second database: `createdb first_hundred_users_test`, then `DATABASE_URL=postgres://localhost:5432/first_hundred_users_test pnpm db:setup`.

## Limits

- AI visitors are not a sample of your real customers. "4 of 10 gave up" is a lead to check, not a forecast.
- A local copy accepts requests from your own computer only. The hosted copy is open to listed people only. See [docs/hosting.md](docs/hosting.md).
