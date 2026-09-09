#!/usr/bin/env bash
# Creates the secret files Compose bind-mounts, so `docker compose up` starts even
# before you have every credential. Existing files are never touched.
#
# Docker bind-mounts a secret from a path on the host. If that path does not exist
# the daemon refuses to start the container, with an error about the mount rather
# than about the credential - which is why this exists.
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1
mkdir -p secrets

# name:what it is:is the app usable without it
SECRETS=(
  "anthropic_api_key:Anthropic API key (sk-ant-...):the AI readings fall back to templates"
  "google_client_secret:Google OAuth client secret (GOCSPX-...):nobody can sign in"
)

created=0
empty=0

for entry in "${SECRETS[@]}"; do
  name="${entry%%:*}"
  rest="${entry#*:}"
  what="${rest%%:*}"
  without="${rest#*:}"
  path="secrets/$name"

  if [ ! -e "$path" ]; then
    # 600, not 400: you still have to paste the value in. Tighten it afterwards.
    (umask 177 && : > "$path")
    echo "created  $path"
    created=$((created + 1))
  fi

  if [ ! -s "$path" ]; then
    echo "  EMPTY  $path"
    echo "         needs: $what"
    echo "         until then: $without"
    empty=$((empty + 1))
  else
    mode=$(stat -f '%Lp' "$path" 2>/dev/null || stat -c '%a' "$path" 2>/dev/null)
    if [ -n "$mode" ] && [ "$((8#$mode & 8#077))" -ne 0 ]; then
      echo "  LOOSE  $path is mode $mode; run: chmod 400 $path"
    else
      echo "     ok  $path"
    fi
  fi
done

echo
if [ "$empty" -gt 0 ]; then
  cat <<TXT
$empty file(s) still empty. Compose will start, but see above for what is disabled.
To fill one in (replace the placeholder with the real value):

  printf '%s' 'PASTE_VALUE_HERE' > secrets/google_client_secret
  chmod 400 secrets/google_client_secret

Google credentials: docs/AUTH.md
TXT
else
  echo "All secrets present."
fi

# Never a failure: an empty secret is a valid state to boot in.
exit 0
