# Run it in containers

You need Docker, a Clerk application for sign-in and an OpenAI API key. Create a file called `.env` next to `compose.yaml`. Git ignores it.

```
KEY_SECRET=replace with the output of openssl rand -hex 32
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_... from Clerk's API keys page
CLERK_SECRET_KEY=sk_... from the same page
POSTGRES_PASSWORD=letters and digits only
```

`openssl rand -hex 16` makes a good password. If a value is missing, Docker names it and starts nothing. Then start everything:

```bash
docker compose up --build
```

Open http://127.0.0.1:3050/app. The first build downloads Chromium and its system packages, so it takes several minutes.

- **Port taken?** Add `WEB_PORT=3054` to `.env`.
- **More visitors at once?** Add `CROWD_AT_ONCE=6`. The default here is 3.
- **Stop:** `docker compose down`. Visits and screenshots are kept.
- **Delete everything:** `docker compose down --volumes`. This cannot be undone.
- The practice shop is not reachable from the containers. Use `pnpm dev` for that.

## Safety

- The web app is published on this computer only, and Postgres is not published at all.
- The web app and worker run as an ordinary user with no extra system rights.
- The web app and worker share KEY_SECRET. Each person adds their own OpenAI key in Settings.
- Only the web app gets the Clerk keys. They are read when it starts and are not stored in the image, so run `docker compose up` again after changing them.
- `docker/seccomp.json` is Docker's own default profile plus permission for `clone`, `setns`, `unshare` and `chroot`, which Chromium needs to build its sandbox. The worker does not need administrator rights for it.

When it starts, the worker opens Chromium and asks the system whether the page is really inside a sandbox. If not, it stops with "No visitors were started" and never opens a website. It does not fall back to an open browser.

To check a server before relying on it:

```bash
docker compose run --rm --no-deps worker node_modules/.bin/tsx src/worker/sandbox.ts
```

If the server refuses, it blocks user namespaces. Allow them on the server. Do not run the worker as root, add `SYS_ADMIN` or turn the sandbox off.
