# Sign-in setup, step by step

> ## Current mode: username & password
>
> Google sign-in is **temporarily switched off**. The app uses local accounts:
> register a username and password, and a profile is created on the spot.
>
> **No Google code was deleted.** The redirect flow, the callback, One Tap and its
> JWKS verifier are all still here, still compiled, still tested. They are gated
> behind one setting:
>
> ```bash
> BZAAS_AUTH_MODE=password   # default today: local accounts only
> BZAAS_AUTH_MODE=google     # Google only, as before
> BZAAS_AUTH_MODE=both       # both on the same screen
> ```
>
> To go back to Google, set `BZAAS_AUTH_MODE=google`, finish the Console steps
> below, and restart. Nothing else changes. Accounts created with a password keep
> working in `both` mode.
>
> ### How local accounts work
>
> - Passwords are hashed with **scrypt** (N=2^16, r=8, p=1 — 64MB, ~120ms per
>   attempt), with a random 16-byte salt each. The parameters are stored inside
>   each hash, so they can be raised later without invalidating anyone's password.
> - The plaintext is never written anywhere. Two accounts with the same password
>   get different hashes.
> - A wrong password and a username that does not exist take the same time to
>   answer and return the same message, so the form cannot be used to find out who
>   has an account.
> - 8 failed attempts locks that one username for 15 minutes. Other accounts are
>   unaffected.
> - Usernames are 3–24 characters of `a-z 0-9 . _ -`, compared case-insensitively.
>
> Sharing rules are identical either way: **the roster is shared, parties are
> private.** See "Who can see what" below.

The rest of this document covers Google sign-in, for when you switch it back on.

BZAAS uses Google sign-in. There are no passwords in this app, and none are stored.

## First: what the client ID and client secret actually are

They identify **the application**, not any user. You get one pair, once, and it is
shared by everybody who signs in.

| | What it is | Who sees it |
|---|---|---|
| **Client ID** | Your app's public name at Google. Sent to the browser in the consent URL. | Everyone. Not a secret. |
| **Client secret** | Your app's password to Google. Proves the token request really came from your server. | Only your server. |

Think of it as your app registering with Google: *"I am BZAAS, users may be sent
back to `https://bzaas.example.com/api/auth/callback`."* The secret is how Google
knows a later request is genuinely from you and not from someone who copied your
client ID out of a URL.

**Your users never see either value, and never create one.** They click one button,
pick their Google account, and they are in. Nobody but you touches Google Cloud
Console.

You get both values in Step 1 below, put them on the server in Step 2, and never
think about them again unless you rotate them.

---

## Step 1 — Create the OAuth client at Google

1. Go to <https://console.cloud.google.com/apis/credentials>.
2. Pick a project, or create one. Any name.
3. If it asks you to configure the **OAuth consent screen** first:
   - User type: **External** (unless everyone is in your Google Workspace, then **Internal**).
   - App name, your support email, developer email. Nothing else is required.
   - Scopes: leave empty. This app asks for `openid email profile` at request time,
     which are non-sensitive and need no verification.
   - While the app is in **Testing**, only accounts you list under **Test users**
     can sign in. Add yourself and anyone else who needs access. That is usually
     what you want; you do not need to publish or get verified.
4. **Credentials → Create credentials → OAuth client ID**.
5. Application type: **Web application**.
6. Under **Authorized JavaScript origins**, add every origin the app is served
   from. **One Tap does not appear without this** — it is a separate list from the
   redirect URIs below, and it holds origins only, with no path:

   | Where you run it | JavaScript origin |
   |---|---|
   | Local dev | `http://localhost:3579` |
   | Deployed | `https://your-domain.example.com` |

7. Under **Authorized redirect URIs**, add the callback for every origin you will
   use. It must match character for character:

   | Where you run it | Redirect URI to register |
   |---|---|
   | Local dev | `http://localhost:3579/api/auth/callback` |
   | Deployed | `https://your-domain.example.com/api/auth/callback` |

   Add both if you use both. A mismatch here is the single most common failure, and
   Google reports it as `redirect_uri_mismatch` on its own error page.

8. Create. Google shows you a **Client ID** and a **Client secret**. Keep the tab
   open for the next step.

---

## Step 2 — Put the two values where the app looks

### Local development

```bash
mkdir -p secrets
printf '%s' 'PASTE_THE_CLIENT_SECRET_HERE' > secrets/google_client_secret
chmod 400 secrets/google_client_secret
```

> Replace `PASTE_THE_CLIENT_SECRET_HERE` with the actual secret, quotes included.
> It starts with `GOCSPX-`. Do not type the placeholder literally.

Then create `.env.local` (already gitignored):

```bash
cat > .env.local <<'EOF'
GOOGLE_CLIENT_ID=123456789-abcdef.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET_FILE=./secrets/google_client_secret
BZAAS_BASE_URL=http://localhost:3579
EOF
```

Run it:

```bash
npm run dev
```

### Docker

Create the secret files first. Compose bind-mounts them from the host, and the
daemon refuses to start if a path is missing — so this has to happen before
`docker compose up`, even for credentials you do not have yet:

```bash
npm run init:secrets
```

It creates anything missing, empty and mode 600, and never touches a file that
already has a value. Then fill in the real one:

```bash
printf '%s' 'PASTE_THE_CLIENT_SECRET_HERE' > secrets/google_client_secret
chmod 400 secrets/google_client_secret

GOOGLE_CLIENT_ID=123456789-abcdef.apps.googleusercontent.com \
BZAAS_BASE_URL=https://your-domain.example.com \
docker compose up --build
```

The client secret is mounted at `/run/secrets/google_client_secret` as a tmpfs
file. It is never written to an image layer and never appears in `docker inspect`.

---

## What is committed and what is not

| File | Committed? |
|---|---|
| `secrets/google_client_secret` | **No.** `secrets/*` is gitignored except its README. |
| `.env.local` | **No.** |
| `docker-compose.yml`, `.env.example` | Yes — they contain paths and placeholders, never values. |

The **client ID is not a secret**. It is sent to the browser in the consent URL by
design, and Google's own docs say so. Committing it is fine; only the secret matters.
`npm run check:secrets` scans staged files before every commit.

---

## What signing in looks like for a user

There are two paths, and the user does not choose between them — whichever is
available just happens.

**One Tap (usually zero clicks).** If they are signed in to Google in that browser,
a small "Continue as …" prompt appears on the sign-in screen by itself. Tapping it
signs them in without leaving the page. If they have used the app before, Google can
select the account automatically and they never touch anything.

**The button (one click).** Whenever One Tap does not appear — third-party sign-in
turned off, a browser that blocks it, or Google's own cooldown after the prompt has
been dismissed a few times — the **เข้าสู่ระบบด้วย Google** button is the whole
flow. One click, Google's screen, back, done. The button is always there; One Tap
never replaces it.

Either way no password is typed into BZAAS and no account is created by hand. Every
later visit is silent: the session cookie lasts 30 days.

The app does **not** force Google's account chooser, which is what keeps the button
to a single click. The chooser is still reachable when it is actually wanted — the
**ใช้บัญชี Google อื่น** link, and automatically right after signing out, so
switching accounts is always possible. Signing out also clears Google's
auto-selection, so it will not immediately sign the same account back in.

### Why One Tap needs more checking than the button

Both paths end in a Google ID token, but they arrive differently, and that changes
what has to be verified:

| | Button (authorization code) | One Tap |
|---|---|---|
| How the token arrives | direct TLS call from this server to Google's token endpoint, authenticated with the client secret | handed to the page by Google's script, then posted here |
| Client secret involved | yes | **no** |
| Signature checked against Google's JWKS | not required — origin is already established | **required** |
| Replay defence | single-use PKCE transaction + `state` | single-use server-issued `nonce` |

So One Tap credentials go through full RS256 signature verification against
`https://www.googleapis.com/oauth2/v3/certs`, with the algorithm pinned (an
`alg: none` or HS256 token is refused outright), `aud` checked against this app's
client id (a token minted for a *different* Google app is refused), `iss`, `exp` and
`iat` checked, and the nonce consumed exactly once.

## Who can see what

| | Shared | Private |
|---|---|---|
| **Roster** — every character anyone adds | ✅ everyone sees all of them | |
| **Parties** — the groups you build | | ✅ only you |

Concretely: if you add a character, every signed-in user sees it in the roster and
can drag it into *their* party. They never see which parties you built, or who is in
them. Your party list is scoped to your account in SQL, on every read and every
write — not filtered after the fact.

Two consequences worth knowing:

- **A character in the roster is deletable only by the account that added it.**
  Deleting removes it from *everyone's* parties, so it is not something one user
  gets to do to another's work.
- **The first account to sign in adopts everything that predates sign-in.** If you
  had a roster and parties before adding auth, they are not orphaned — they become
  that first account's. This runs once.

---

## How the login actually works

Standard OAuth 2.0 authorization code flow with PKCE:

1. `/api/auth/login` mints a `state`, a `nonce`, and a PKCE verifier, stores them
   server-side in `oauth_tx`, and redirects to Google. The browser gets only an
   opaque transaction id in an `httpOnly` cookie.
2. Google sends the user back to `/api/auth/callback?code=…&state=…`.
3. The callback consumes the transaction **once**, requires `state` to match, then
   exchanges the code at Google's token endpoint over TLS using the client secret
   and the PKCE verifier.
4. The returned ID token's claims are checked (`iss`, `aud`, `nonce`, `exp`, and a
   verified email). Its signature is not re-verified: the token arrived on a direct,
   authenticated TLS connection to Google, which is the case Google documents as not
   requiring it.
5. A session is created. The cookie holds a 256-bit random token; the database
   stores only its SHA-256, so a database dump cannot be replayed as a login.

Sessions last 30 days. Signing out deletes the row server-side, so a copied cookie
dies with it.

---

## When it does not work

| Symptom | Cause |
|---|---|
| Google shows `redirect_uri_mismatch` | The registered URI is not exactly `<BZAAS_BASE_URL>/api/auth/callback`. Check scheme, port, and trailing slash. |
| `docker compose` fails: **"bind source path does not exist: …/secrets/google_client_secret"** | The secret file has not been created. Compose mounts it from the host, so it must exist even when empty. Run `npm run init:secrets`, then `docker compose up --build`. |
| Sign-in button missing, "ยังไม่ได้ตั้งค่า" | `GOOGLE_CLIENT_ID` is unset, or the secret file is missing or empty. An empty secret file is fine for booting — the app starts and simply reports that sign-in is not configured. |
| `state_mismatch` | The attempt took longer than 10 minutes, the cookie was blocked, or the link was reused. Just sign in again. |
| `exchange_failed` | Wrong client secret, or the server cannot reach `oauth2.googleapis.com`. |
| `Error 403: access_denied` | The consent screen is in Testing and this address is not a listed test user. |
| Signed in, then immediately signed out | Running production over plain `http`: the `Secure` cookie is dropped. Serve over HTTPS, or set `BZAAS_INSECURE_COOKIES=1` on a trusted network. |
| One Tap prompt never appears | Most often the origin is missing from **Authorized JavaScript origins** (Step 1.6). It is also suppressed when the user is not signed in to Google, has third-party sign-in disabled, is in a private window, or has dismissed the prompt several times — Google then backs off for a while. The button always works; this is a convenience, not the sign-in path. |
| One Tap shows, then "เข้าสู่ระบบอัตโนมัติไม่สำเร็จ" | The credential failed verification, or this server could not reach `googleapis.com` to fetch Google's signing keys. Use the button. |
