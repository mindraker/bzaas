# Handling the Anthropic credential

## The rule

The key is delivered as a **file**, and the app reads it at request time. It is never
an environment variable in a deployed configuration, never baked into an image, and
never returned by any endpoint.

## Why not an environment variable

An environment variable is not a secret store. It is readable by:

- anyone who can run `docker inspect` or `docker compose config` against the host
- any process in the namespace that can read `/proc/<pid>/environ`
- crash reporters and APM agents, which routinely serialise the environment
- log shippers, when a stack trace or a `printenv` in a debug path goes out

A mounted file avoids all of that. It can be root-owned and mode `0400`, it is absent
from container metadata, and it is absent from every image layer.

`ANTHROPIC_API_KEY` still works as a fallback, because sometimes it is all a platform
offers. When the app resolves a credential that way it logs a warning explaining the
tradeoff, and `/api/status` reports the warning too.

## Resolution order

Strongest first. The first source that yields a value wins.

| # | Source | Notes |
|---|---|---|
| 1 | `ANTHROPIC_API_KEY_FILE` | Path to a mounted secret. The preferred form. |
| 2 | `ANTHROPIC_AUTH_TOKEN_FILE` | Same, for a bearer token. |
| 3 | `ANTHROPIC_API_KEY` | Works, warns. |
| 4 | `ANTHROPIC_AUTH_TOKEN` | Works, warns. |
| 5 | `~/.claude/.credentials.json` | Local development only. |
| 6 | macOS keychain `Claude Code-credentials` | Local development only. |

**Sources 5 and 6 are disabled when `NODE_ENV=production`.** A production process must
never quietly authenticate as whoever is logged into the build machine, and the
failure mode of that mistake (an app running on a developer's personal credential)
is silent. In a container they are absent anyway; the guard is defence in depth.

## What may leave the process

Only these three things, ever:

- the **source label**, e.g. `ANTHROPIC_API_KEY_FILE` (not a path, not a value)
- a **fingerprint**: `sha256:<12 hex>` plus the length. It identifies which key is
  loaded and changes when the key rotates, and it reveals no character of the key
- the **endpoint** and **model ids**, which are configuration, not credentials

`/api/status` returns exactly that set. The credential value is never logged, never
serialised, and never sent anywhere except the Anthropic SDK.

## Compose

```bash
mkdir -p secrets
printf '%s' 'sk-ant-...' > secrets/anthropic_api_key
chmod 400 secrets/anthropic_api_key
docker compose up --build
```

`printf` rather than `echo` so no trailing newline is added and the value is less
likely to be captured by history expansion. `secrets/*` is gitignored except its
README.

The container additionally runs:

| Setting | Effect |
|---|---|
| `user 10001` | non-root; the app cannot write to `/app` |
| `read_only: true` | root filesystem is immutable; only `/data` and a small `/tmp` are writable |
| `cap_drop: [ALL]` | no Linux capabilities |
| `no-new-privileges` | setuid binaries cannot escalate |
| `ports: 127.0.0.1:3579` | not published to the network by default |

## Other platforms

The app only ever reads `ANTHROPIC_API_KEY_FILE`, so anything that lands the key in a
file works unchanged:

| Platform | Mechanism |
|---|---|
| Kubernetes | `Secret` projected as a volume; set the variable to the projected path |
| Docker Swarm | `docker secret create`; already at `/run/secrets/<name>` |
| ECS / Fargate | Secrets Manager or SSM, written to a file in the entrypoint |
| Nomad | a `template` stanza rendering a Vault secret to disk |
| systemd | `LoadCredential=`, then point at `$CREDENTIALS_DIRECTORY/<name>` |

## Endpoint

`ANTHROPIC_BASE_URL` routes calls through a gateway or egress proxy. It is
configuration rather than a credential, so it belongs in `environment:` in plain
sight. Unset means `api.anthropic.com`.

## Rotation

1. Write the new key to `secrets/anthropic_api_key`.
2. `docker compose up -d --force-recreate bzaas`.

The credential is resolved once per process, so a restart is required. The fingerprint
in the boot log changes, which is how you confirm the new key is live without printing
it.

## Verified

The compose stack was built and run, and these were checked against the running
container rather than assumed:

- the key does not appear in `docker inspect` output
- `grep -r 'sk-ant' /` across the image filesystem returns nothing
- `/run/secrets/anthropic_api_key` is mode `0400`
- the runtime user is `uid=10001`, and `/app` is read-only
- with an invalid key, readings fall back to templates and status reports `OFFLINE`
