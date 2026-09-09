"use client";

import { useEffect, useRef, useState } from "react";
import { Users, ShieldCheck, Sword } from "@phosphor-icons/react";

const GIS_SRC = "https://accounts.google.com/gsi/client";

/** Loads Google Identity Services once, however many times this mounts. */
let gisLoader: Promise<void> | null = null;

function loadGis(): Promise<void> {
  if (gisLoader) return gisLoader;
  gisLoader = new Promise<void>((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const el = document.createElement("script");
    el.src = GIS_SRC;
    el.async = true;
    el.defer = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("could not load Google Identity Services"));
    document.head.appendChild(el);
  });
  return gisLoader;
}

const ERRORS: Record<string, string> = {
  google_disabled: "ตอนนี้ปิดการเข้าสู่ระบบด้วย Google ชั่วคราว ใช้ชื่อผู้ใช้และรหัสผ่านแทน",
  not_configured:
    "ยังไม่ได้ตั้งค่า Google OAuth บนเซิร์ฟเวอร์นี้ ดูวิธีตั้งค่าได้ที่ docs/AUTH.md",
  declined: "ยกเลิกการเข้าสู่ระบบ ลองใหม่ได้เลย",
  state_mismatch: "เซสชันล็อกอินหมดอายุหรือไม่ตรงกัน กดเข้าสู่ระบบใหม่อีกครั้ง",
  exchange_failed: "แลกโทเคนกับ Google ไม่สำเร็จ ลองใหม่อีกครั้ง",
  bad_request: "คำขอไม่สมบูรณ์ กดเข้าสู่ระบบใหม่อีกครั้ง",
};

/** The title screen. Centered on purpose: it is a menu, not a content page. */
export function SignIn({
  error,
  configured,
  signedOut,
  passwordEnabled,
  onSignedIn,
}: {
  error: string | null;
  /** Google is configured *and* enabled for this deployment. */
  configured: boolean;
  /** Straight after a sign-out, so the button offers the chooser instead of
   *  silently signing the same account back in. */
  signedOut: boolean;
  passwordEnabled: boolean;
  onSignedIn: () => void;
}) {
  const message = error ? (ERRORS[error] ?? "เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง") : null;
  const [oneTapBusy, setOneTapBusy] = useState(false);
  const [oneTapError, setOneTapError] = useState<string | null>(null);
  // React runs effects twice in development. One Tap must be initialised once.
  const started = useRef(false);

  useEffect(() => {
    if (!configured || started.current) return;
    started.current = true;
    let cancelled = false;

    (async () => {
      try {
        const cfg = await fetch("/api/auth/onetap").then((r) => r.json());
        if (!cfg.enabled || cancelled) return;
        await loadGis();
        const id = window.google?.accounts?.id;
        if (!id || cancelled) return;

        id.initialize({
          client_id: cfg.client_id,
          // Google embeds this in the credential, and the server consumes it once.
          nonce: cfg.nonce,
          auto_select: true,
          cancel_on_tap_outside: false,
          context: "signin",
          // One Tap moved to FedCM in Chrome; without this the prompt is suppressed.
          use_fedcm_for_prompt: true,
          itp_support: true,
          callback: async (response) => {
            if (!response.credential) return;
            setOneTapBusy(true);
            setOneTapError(null);
            try {
              const res = await fetch("/api/auth/onetap", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ credential: response.credential, nonce: cfg.nonce }),
              });
              if (!res.ok) throw new Error("rejected");
              // Full load so the board mounts with the session already in place.
              window.location.href = "/";
            } catch {
              setOneTapBusy(false);
              setOneTapError("เข้าสู่ระบบอัตโนมัติไม่สำเร็จ กดปุ่มด้านล่างแทนได้เลย");
            }
          },
        });

        if (signedOut) {
          // The user just left on purpose. Clear Google's auto-select so the next
          // visit does not silently sign them straight back in, and do not prompt.
          id.disableAutoSelect();
          return;
        }
        id.prompt();
      } catch {
        // One Tap is a convenience. If the script is blocked, the browser has
        // third-party sign-in turned off, or the prompt is in its cooldown, the
        // button below is the whole flow and still works.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [configured, signedOut]);

  return (
    <div className="grid min-h-[100dvh] place-items-center px-4 py-10">
      <div className="window-in w-full max-w-[560px]">
        <section className="win px-6 py-8 text-center sm:px-10 sm:py-10">
          <h1 className="m-0 font-[family-name:var(--font-display)] text-[28px] leading-none tracking-[0.08em] text-gold sm:text-[36px]">
            BZAAS
          </h1>
          <p className="m-0 mt-3 font-[family-name:var(--font-ui)] text-[12px] tracking-[0.22em] text-ink-dim">
            BAZI AS A SERVICE
          </p>

          <p className="mx-auto m-0 mt-6 max-w-[44ch] text-[15px] leading-relaxed text-ink-dim">
            เข้าสู่ระบบเพื่อสร้างตัวละครจากวันเดือนปีเกิด ดูผังปาจื่อเต็ม
            และจัดปาร์ตี้ของตัวเอง
          </p>

          {message ? (
            <p
              role="alert"
              className="win-sunken m-0 mt-6 px-3 py-2 text-[14px] leading-relaxed text-danger"
            >
              {message}
            </p>
          ) : oneTapError ? (
            <p
              role="alert"
              className="win-sunken m-0 mt-6 px-3 py-2 text-[14px] leading-relaxed text-gold"
            >
              {oneTapError}
            </p>
          ) : signedOut ? (
            <p
              role="status"
              className="win-sunken m-0 mt-6 px-3 py-2 text-[14px] leading-relaxed text-gold"
            >
              ออกจากระบบแล้ว
            </p>
          ) : null}

          {passwordEnabled ? (
            <LocalAuth onSignedIn={onSignedIn} showDivider={configured} />
          ) : null}

          <div className={passwordEnabled ? "mt-4" : "mt-8"}>
            {configured ? (
              // A plain link, not fetch: the OAuth flow is a full-page redirect and
              // must survive being opened in a new tab or restored from history.
              <>
                {oneTapBusy ? (
                  <p
                    role="status"
                    className="m-0 mb-3 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-gold"
                  >
                    SIGNING IN...
                  </p>
                ) : null}
                <a
                  href={signedOut ? "/api/auth/login?switch=1" : "/api/auth/login"}
                  className="btn-gold mx-auto flex w-full max-w-[340px] items-center justify-center gap-3 px-4 py-3 text-[15px] no-underline"
                >
                  <GoogleMark />
                  <span>เข้าสู่ระบบด้วย Google</span>
                </a>
                <a
                  href="/api/auth/login?switch=1"
                  className="mt-3 inline-block font-[family-name:var(--font-ui)] text-[12px] text-ink-dim underline underline-offset-4 hover:text-gold"
                >
                  ใช้บัญชี Google อื่น
                </a>
              </>
            ) : passwordEnabled ? null : (
              <p className="win-sunken m-0 px-3 py-3 text-[14px] leading-relaxed text-ink-dim">
                เซิร์ฟเวอร์นี้ยังไม่ได้ตั้งค่า <code>GOOGLE_CLIENT_ID</code> และ{" "}
                <code>GOOGLE_CLIENT_SECRET_FILE</code> ดูขั้นตอนใน{" "}
                <code>docs/AUTH.md</code>
              </p>
            )}
          </div>

          <ul className="m-0 mt-8 grid list-none gap-3 p-0 text-left sm:grid-cols-3">
            <Point
              icon={<Users size={16} weight="fill" />}
              title="ROSTER ร่วมกัน"
              body="ตัวละครที่ใครเพิ่มก็ตาม ทุกคนเห็นและหยิบไปใช้ได้"
            />
            <Point
              icon={<Sword size={16} weight="fill" />}
              title="PARTY ส่วนตัว"
              body="ปาร์ตี้ที่คุณตั้งขึ้น เห็นได้คนเดียว ไม่แชร์ให้ใคร"
            />
            <Point
              icon={<ShieldCheck size={16} weight="fill" />}
              title="เก็บรหัสผ่านปลอดภัย"
              body={
                passwordEnabled
                  ? "รหัสผ่านถูกแฮชด้วย scrypt พร้อม salt ไม่เก็บรหัสผ่านจริง"
                  : "ยืนยันตัวตนผ่าน Google เราเก็บแค่ชื่อ อีเมล และรูปโปรไฟล์"
              }
            />
          </ul>
        </section>
      </div>
    </div>
  );
}

/** Username/password, with register and login on one switchable form. */
function LocalAuth({
  onSignedIn,
  showDivider,
}: {
  onSignedIn: () => void;
  showDivider: boolean;
}) {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const registering = tab === "register";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);

    if (registering && password !== confirm) {
      return setErr("รหัสผ่านสองช่องไม่ตรงกัน");
    }

    setBusy(true);
    try {
      const res = await fetch(registering ? "/api/auth/register" : "/api/auth/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.error ?? "เข้าสู่ระบบไม่สำเร็จ");
        return;
      }

      // The server said yes, but that only means it *sent* a cookie. If the browser
      // refused to keep it - a Secure cookie on a plain-http origin, cookies blocked
      // for this site, a proxy stripping Set-Cookie - reloading here would land back
      // on this screen with no explanation. Confirm the session exists first.
      const me = await fetch("/api/me", { cache: "no-store" }).then((r) => r.json());
      if (!me.user) {
        setErr(
          window.location.protocol === "http:"
            ? "เข้าสู่ระบบสำเร็จ แต่เบราว์เซอร์ไม่เก็บคุกกี้เซสชัน เพราะหน้านี้เปิดผ่าน http ให้ตั้งค่า HTTPS หรือดู docs/DEPLOY.md"
            : "เข้าสู่ระบบสำเร็จ แต่เบราว์เซอร์ไม่เก็บคุกกี้เซสชัน ลองเปิดใช้คุกกี้สำหรับเว็บนี้แล้วลองใหม่",
        );
        return;
      }
      onSignedIn();
    } catch {
      setErr("ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-7 text-left">
      <div className="mb-3 flex gap-1.5" role="tablist" aria-label="เข้าสู่ระบบหรือสมัครสมาชิก">
        {(["login", "register"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => {
              setTab(t);
              setErr(null);
            }}
            className="flex-1 border-2 px-2 py-1.5 font-[family-name:var(--font-ui)] text-[12px] tracking-widest transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            style={{
              borderColor: tab === t ? "#f5c542" : "#3d4d94",
              background: tab === t ? "#1b1f4d" : "#0a0f33",
              color: tab === t ? "#f5c542" : "#9aa4d8",
            }}
          >
            {t === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="flex flex-col gap-2.5">
        <label className="block">
          <span className="mb-1 block font-[family-name:var(--font-ui)] text-[11px] tracking-widest text-ink-dim">
            USERNAME
          </span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
            minLength={3}
            maxLength={24}
            pattern="[a-zA-Z0-9._\-]{3,24}"
            title="3-24 ตัว ใช้ได้เฉพาะ a-z 0-9 . _ -"
            className="field w-full px-2 py-2 text-[15px]"
          />
        </label>

        <label className="block">
          <span className="mb-1 block font-[family-name:var(--font-ui)] text-[11px] tracking-widest text-ink-dim">
            PASSWORD
          </span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            // Tells a password manager to offer a new password on register and the
            // saved one on login, rather than guessing from the field name.
            autoComplete={registering ? "new-password" : "current-password"}
            required
            minLength={registering ? 8 : undefined}
            maxLength={200}
            className="field w-full px-2 py-2 text-[15px]"
          />
        </label>

        {registering ? (
          <label className="block">
            <span className="mb-1 block font-[family-name:var(--font-ui)] text-[11px] tracking-widest text-ink-dim">
              CONFIRM PASSWORD
            </span>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              required
              className="field w-full px-2 py-2 text-[15px]"
            />
          </label>
        ) : null}

        {err ? (
          <p role="alert" className="win-sunken m-0 px-2 py-1.5 text-[13px] leading-snug text-danger">
            {err}
          </p>
        ) : null}

        <button type="submit" disabled={busy} className="btn-gold mt-1 w-full px-4 py-2.5 text-[15px]">
          {busy ? "..." : registering ? "สมัครและเข้าสู่ระบบ" : "เข้าสู่ระบบ"}
        </button>

        {registering ? (
          <p className="m-0 text-[12px] leading-snug text-ink-dim">
            รหัสผ่านอย่างน้อย 8 ตัว · สมัครเสร็จจะเข้าสู่ระบบให้อัตโนมัติ
            และสร้างโปรไฟล์ของคุณทันที
          </p>
        ) : null}
      </form>

      {showDivider ? (
        <div className="mt-6 flex items-center gap-3" aria-hidden>
          <span className="h-px flex-1 bg-[#3d4d94]" />
          <span className="font-[family-name:var(--font-ui)] text-[11px] tracking-widest text-ink-dim">
            OR
          </span>
          <span className="h-px flex-1 bg-[#3d4d94]" />
        </div>
      ) : null}
    </div>
  );
}

function Point({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <li className="win-sunken px-3 py-3">
      <p className="m-0 flex items-center gap-1.5 whitespace-nowrap font-[family-name:var(--font-ui)] text-[11px] tracking-widest text-gold">
        <span aria-hidden className="shrink-0">
          {icon}
        </span>
        {title}
      </p>
      <p className="m-0 mt-1.5 text-[13px] leading-snug text-ink-dim">{body}</p>
    </li>
  );
}

/** Google's mark, inlined rather than hotlinked: no third-party request on the
 *  sign-in screen, and the button cannot render half-drawn if that host is slow. */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden focusable="false">
      <path
        fill="#4285F4"
        d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"
      />
      <path
        fill="#34A853"
        d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z"
      />
      <path
        fill="#FBBC05"
        d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24s.85 6.91 2.34 9.88l7.35-5.7z"
      />
      <path
        fill="#EA4335"
        d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z"
      />
    </svg>
  );
}
