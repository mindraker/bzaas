# secrets/

Files here are mounted into the container by `docker compose` as Docker secrets.
**Nothing in this directory is committed**; see the repository `.gitignore`.

Create the files first — Compose bind-mounts them from the host and will not start
if a path is missing, even for a credential you do not have yet:

```bash
npm run init:secrets
```

Then fill them in:

```bash
printf '%s' 'sk-ant-...'  > secrets/anthropic_api_key    # no trailing newline needed
printf '%s' 'GOCSPX-...'  > secrets/google_client_secret # Google OAuth client secret
chmod 400 secrets/anthropic_api_key secrets/google_client_secret
```

The Google **client ID** is not a secret and does not belong here - it ships to the
browser in the consent URL. It goes in `GOOGLE_CLIENT_ID` as ordinary configuration.
See `docs/AUTH.md`.

`printf` rather than `echo` keeps the value out of most shells' history expansion and
adds no trailing newline. The app trims whitespace either way.

If the file is group- or world-readable the app logs a warning at boot naming the
mode. Fix it rather than ignoring it.

## Not using Compose

Any mechanism that lands the key in a file works, because the app only ever reads
`ANTHROPIC_API_KEY_FILE`:

| Platform | Mechanism |
|---|---|
| Kubernetes | a `Secret` projected as a volume, `ANTHROPIC_API_KEY_FILE=/etc/anthropic/key` |
| Docker Swarm | `docker secret create`, already file-based at `/run/secrets/...` |
| ECS / Fargate | Secrets Manager or SSM, written to a file by the entrypoint |
| Nomad | a `template` stanza rendering a Vault secret to disk |
| Systemd | `LoadCredential=`, then point the variable at `$CREDENTIALS_DIRECTORY/key` |

`ANTHROPIC_API_KEY` as a plain environment variable still works and is checked after
the file sources, but the app logs a warning explaining why it is weaker.
