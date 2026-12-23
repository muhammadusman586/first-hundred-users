# Run it in containers

You need Docker and an OpenAI API key. Create a file called `.env` next to `compose.yaml`. Git ignores it.

```
KEY_SECRET=replace with the output of openssl rand -hex 32
POSTGRES_PASSWORD=letters and digits only
```

`openssl rand -hex 16` makes a good password. Then start everything:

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
- `docker/seccomp.json` is Docker's own default profile plus permission for `clone`, `setns`, `unshare` and `chroot`, which Chromium needs to build its sandbox. The worker does not need administrator rights for it.

The worker requests Chromium's sandbox explicitly. Check worker startup and a practice visit on a host with user namespaces enabled before relying on this setup. A failed launch does not fall back to an unsandboxed browser.
