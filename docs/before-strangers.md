# Before strangers may use it

In this order. None of it is built yet.

1. **Chromium's sandbox on.** Visitors open pages written by anyone, and today a browser bug could reach the worker, its OpenAI key and the database. Add `chromiumSandbox: true` in `src/lib/browser.ts`.
2. **Sign-in, and private results.** Today anyone who can open the app sees the latest 20 visits and can open, stop or delete them. Every visit needs an owner, checked on every page, action, live update and screenshot.
3. **Spending limits per person.** Each visit has a limit, but one person can start any number of visits. Add a daily and monthly limit per person, a limit for the whole app, and a hard limit in the OpenAI account. Reserve the money when a visit starts, because visitors already inside can go slightly over.
4. **Proof they own the website.** Today it is only a tick box. Ask for a DNS record or a file on the site containing a code we give them. Check it before every visit, and cover only the exact address that was proved.
5. **Abuse limits.** One visit at a time per person, small crowds for new accounts, a daily limit per website whoever asks, and fair turns so a crowd of 100 can't block everyone else. Keep sending forms off by default, allow only normal web ports, keep a record of who visited what, and give website owners a way to complain and be blocked from visits.
6. **How long screenshots are kept.** Done for new visits: the worker deletes their screenshots 14 days after the visit ends, and New visit says so. Written results stay. Visits made before this change are never cleaned up automatically. Still to do: delete everything when an account is closed.
