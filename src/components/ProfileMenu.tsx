"use client";

import { useEffect, useRef, useState } from "react";
import { SignOut, User as UserIcon } from "@phosphor-icons/react";

export interface Me {
  id: string;
  name: string;
  email: string;
  picture: string | null;
  created_at: number;
  username?: string | null;
  kind?: "google" | "password";
}

export interface Profile {
  characters_added: number;
  parties: number;
  roster_total: number;
  characters_used: number;
}

export function ProfileMenu({
  me,
  profile,
  onSignOut,
}: {
  me: Me;
  profile: Profile | null;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="btn-pixel flex items-center gap-2 px-2 py-1.5 text-[13px]"
      >
        <Avatar me={me} size={20} />
        <span className="max-w-[14ch] truncate">{me.name}</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="โปรไฟล์"
          className="win absolute right-0 top-[calc(100%+8px)] z-50 w-[286px] p-3 text-left"
        >
          <div className="flex items-center gap-3">
            <Avatar me={me} size={40} />
            <div className="min-w-0">
              <p className="m-0 truncate text-[15px]">{me.name}</p>
              {/* A local account has no email; its username is the identity. */}
              <p className="m-0 truncate text-[12px] text-ink-dim">
                {me.email || (me.username ? `@${me.username}` : "บัญชีในระบบ")}
              </p>
            </div>
          </div>

          {profile ? (
            <dl className="m-0 mt-3 grid grid-cols-2 gap-1.5">
              <Stat label="ตัวละครที่เพิ่ม" value={profile.characters_added} />
              <Stat label="ปาร์ตี้ของฉัน" value={profile.parties} />
              <Stat label="ใช้อยู่ในปาร์ตี้" value={profile.characters_used} />
              <Stat label="ROSTER รวม" value={profile.roster_total} />
            </dl>
          ) : null}

          <p className="m-0 mt-3 text-[12px] leading-snug text-ink-dim">
            ROSTER ใช้ร่วมกันทุกคน · ปาร์ตี้ของคุณเห็นได้คนเดียว
          </p>

          <button
            type="button"
            onClick={onSignOut}
            className="btn-pixel mt-3 flex w-full items-center justify-center gap-1.5 px-2 py-1.5 text-[13px]"
          >
            <SignOut size={13} weight="bold" />
            ออกจากระบบ
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="win-sunken px-2 py-1.5">
      <dt className="m-0 font-[family-name:var(--font-ui)] text-[10px] tracking-wider text-ink-dim">
        {label}
      </dt>
      <dd className="m-0 font-[family-name:var(--font-ui)] text-[16px]">{value}</dd>
    </div>
  );
}

function Avatar({ me, size }: { me: Me; size: number }) {
  const [broken, setBroken] = useState(false);
  if (me.picture && !broken) {
    return (
      // Plain <img>: Google's avatar host is outside next/image's configured
      // remote patterns, and this is a fixed-size decorative thumbnail.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={me.picture}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="shrink-0 border-2 border-[#3d4d94] object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center border-2 border-[#3d4d94] bg-[#0a0f33] text-ink-dim"
      style={{ width: size, height: size }}
    >
      <UserIcon size={Math.round(size * 0.6)} weight="fill" />
    </span>
  );
}
