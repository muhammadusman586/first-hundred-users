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

Add your key to `.env.local`, then open http://127.0.0.1:3050/app to start a visit. The page at `/` explains the project and needs no database.

To try it without a website of your own, run `pnpm practice-site` and send visitors to `http://127.0.0.1:3061`, a mango shop with ten planted problems.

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
- There are no accounts yet, so run it on your own computer only.
