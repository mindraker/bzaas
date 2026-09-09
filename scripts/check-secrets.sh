#!/usr/bin/env bash
# Fails if anything that looks like a real credential is about to be committed.
# Run it before `git commit`, or wire it into a pre-commit hook.
set -uo pipefail

# 20+ characters after the prefix, so the "sk-ant-..." placeholders in the docs
# do not trip it.
# GOCSPX- is Google's OAuth client-secret prefix. The client ID is deliberately
# not matched: it is public by design and appears in the docs.
PATTERN='(sk-ant-[A-Za-z0-9_-]{20,})|(ANTHROPIC_(API_KEY|AUTH_TOKEN)=[A-Za-z0-9_-]{20,})|(GOCSPX-[A-Za-z0-9_-]{10,})|(GOOGLE_CLIENT_SECRET=[A-Za-z0-9_-]{10,})'

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  scope="staged files"
  hits=$(git diff --cached --name-only -z | xargs -0 -r grep -nEI "$PATTERN" 2>/dev/null)
else
  scope="working directory (not a git repo yet)"
  # secrets/ is gitignored by design, so its contents are not a finding.
  hits=$(grep -rnEI "$PATTERN" . \
          --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git \
          --exclude-dir=secrets 2>/dev/null)
fi

if [ -n "$hits" ]; then
  # Report WHERE, never WHAT. A scanner that prints the secret it found has just
  # copied that secret into a terminal, a log, and probably a scrollback buffer.
  echo "REFUSING: credential-shaped strings found in $scope:" >&2
  echo "$hits" | sed -E 's/(sk-ant-[A-Za-z0-9_-]{4})[A-Za-z0-9_-]+/\1<redacted>/g; s/(GOCSPX-)[A-Za-z0-9_-]+/\1<redacted>/g; s/((API_KEY|AUTH_TOKEN|CLIENT_SECRET)=)[A-Za-z0-9_-]{10,}/\1<redacted>/g' >&2
  echo >&2
  echo "Move the value into secrets/ (gitignored): anthropic_api_key, google_client_secret." >&2
  exit 1
fi

# Belt and braces: the secret file itself must never be tracked.
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  tracked=$(git ls-files -- secrets/ | grep -v '^secrets/README.md$' || true)
  if [ -n "$tracked" ]; then
    echo "REFUSING: files under secrets/ are tracked by git:" >&2
    echo "$tracked" >&2
    exit 1
  fi
fi

echo "clean: no credentials in $scope"
