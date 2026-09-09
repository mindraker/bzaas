# Deploying to a VPS

## The thing that just bit you

Sign-in appeared to do nothing: you registered, submitted, and landed back on the
login screen with no error.

The session cookie carried the `Secure` attribute, and **browsers silently discard a
`Secure` cookie on a plain-`http://` origin.** No console error, no network error —
the `Set-Cookie` simply does nothing. So every request after it was anonymous, and
the app put you back on the sign-in screen, correctly, because you had no session.

It worked locally because browsers exempt `localhost` from that rule. A VPS reached
by IP or by a plain-http domain is not exempt.

**This is fixed.** `Secure` is now decided by the scheme you are actually served
over, not by `NODE_ENV`:

1. `BZAAS_BASE_URL` if set — you stating the public origin outright.
2. `X-Forwarded-Proto` — a reverse proxy that terminates TLS, where the app
   legitimately sees http while the browser is on https.
3. Otherwise the request's own scheme.

Plain http now works. And if a cookie still fails to stick for any other reason —
cookies blocked for the site, a proxy stripping `Set-Cookie` — the sign-in screen
now says so instead of bouncing you back in silence.

Pull the new code, rebuild, restart, and sign-in will work as-is over http.

> Over plain http the session cookie travels in the clear, and anyone on the path can
> copy it and become you. Fine for a private test box; put HTTPS in front of anything
> real. The app logs a one-line warning at startup while it is in this state.

## Redeploying after copying the folder

Copying the workspace works, but three directories should not make the trip. Delete
them on the VPS and rebuild there:

```bash
rm -rf node_modules .next        # built on macOS; rebuild on the target
npm ci                           # or: npm install
npm run init:secrets             # creates the files Compose mounts
npm run build
npm run start
```

`node_modules` and `.next` contain platform-specific binaries (Next ships per-OS
SWC builds). Copying them from a Mac to a Linux VPS is the usual cause of a build
that "works but behaves oddly".

Consider whether `data/bzaas.db` should have come along too — it holds the accounts
and charts from your laptop. Delete it for a clean server, keep it to carry your data
over.

## Running it

Node 24+ is required (`node:sqlite`).

```bash
# Foreground, to see the logs while you check it works:
BZAAS_BASE_URL=http://your.vps.ip:3579 npm run start

# Then, once happy, under a process manager so it survives logout and reboot:
```

`systemd` unit, adjust paths and user:

```ini
[Unit]
Description=BZAAS
After=network.target

[Service]
Type=simple
User=bzaas
WorkingDirectory=/opt/bzaas
Environment=NODE_ENV=production
Environment=PORT=3579
Environment=BZAAS_BASE_URL=https://bzaas.example.com
ExecStart=/usr/bin/npm run start
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

### If you used `docker compose`

The compose file publishes to **loopback only**:

```yaml
ports:
  - "127.0.0.1:3579:3579"
```

That is deliberate — it expects a reverse proxy in front. If you are reaching the
app directly from the internet, either put a proxy in front (recommended) or change
that line to `"3579:3579"` and open the port. Publishing straight to the internet
over http means sessions in the clear; see the warning above.

## Putting HTTPS in front

Both examples below pass `X-Forwarded-Proto`, which is what tells the app to mark
the cookie `Secure` again.

**Caddy** — gets a certificate automatically:

```
bzaas.example.com {
    reverse_proxy 127.0.0.1:3579
}
```

Caddy sets `X-Forwarded-Proto` itself. Then set `BZAAS_BASE_URL=https://bzaas.example.com`.

**nginx** with certbot:

```nginx
server {
    listen 443 ssl;
    server_name bzaas.example.com;

    ssl_certificate     /etc/letsencrypt/live/bzaas.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/bzaas.example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3579;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;   # <- required
        proxy_set_header Upgrade           $http_upgrade;
        proxy_set_header Connection        "upgrade";
    }
}
```

## Environment worth setting

| Variable | Why |
|---|---|
| `BZAAS_BASE_URL` | The public origin. Decides cookie `Secure`, and Google's `redirect_uri` must match it. |
| `BZAAS_DB` | Put the database on a path you back up, e.g. `/var/lib/bzaas/bzaas.db`. |
| `BZAAS_AUTH_MODE` | `password` (current), `google`, or `both`. |
| `NODE_ENV=production` | Set by `npm run start` already. |
| `BZAAS_INSECURE_COOKIES=1` | Escape hatch to force-disable `Secure`. You should not need it now. |

## When sign-in still does not work

| Symptom | Cause |
|---|---|
| Submit does nothing, back at the login screen, no message | Old build. The fix adds an explicit message; if you see silence, you are running code from before it. Rebuild. |
| "เบราว์เซอร์ไม่เก็บคุกกี้เซสชัน … http" | The cookie is still being marked `Secure` on an http origin. Check `BZAAS_BASE_URL` does not say `https://` while you actually serve http. |
| Same message, but you *are* on https | Something upstream is stripping `Set-Cookie`. Check the proxy config. |
| Works, then signed out on the next page load | The session cookie is being set for a different host than the one in the address bar. Make `BZAAS_BASE_URL` exactly match. |
| "ลองผิดหลายครั้งเกินไป" | The brute-force lockout: 8 failed attempts locks that username for 15 minutes. Wait it out. |
