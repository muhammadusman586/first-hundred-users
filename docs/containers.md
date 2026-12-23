# Run it in containers

You need Docker and an OpenAI API key. Create a file called `.env` next to `compose.yaml`. Git ignores it.

```
OPENAI_API_KEY=your key
POSTGRES_PASSWORD=letters and digits only
```

`openssl rand -hex 16` makes a good password. Then start everything:

```bash
docker compose up --build
```

Open http://127.0.0.1:3050. The first build downloads Chromium and its system packages, so it takes several minutes.

- **Port taken?** Add `WEB_PORT=3054` to `.env`.
- **More visitors at once?** Add `CROWD_AT_ONCE=6`. The default here is 3.
- **Stop:** `docker compose down`. Visits and screenshots are kept.
- **Delete everything:** `docker compose down --volumes`. This cannot be undone.
- The practice shop is not reachable from the containers. Use `pnpm dev` for that.

## Safety

- The web app is published on this computer only, and Postgres is not published at all.
- The web app and worker run as an ordinary user with no extra system rights.
- Only the worker receives the OpenAI key.
- `docker/seccomp.json` is Docker's own default profile plus permission for `clone`, `setns`, `unshare` and `chroot`, which Chromium needs to build its sandbox. The worker does not need administrator rights for it.

**Chromium's sandbox is still off, because the app starts Chromium without it.** Playwright leaves it off unless told otherwise. `src/lib/browser.ts` needs `chromiumSandbox: true` in `chromium.launch`. The container is ready for that line: with it, Chromium starts sandboxed and all the tests pass.
