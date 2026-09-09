"use client";

import { useState } from "react";
import { Window } from "./Window";

export function SummonForm({
  onCreated,
  busy,
}: {
  onCreated: (input: {
    name: string;
    birth_date: string;
    birth_time: string;
    gender: "male" | "female";
  }) => Promise<string | null>;
  busy: boolean;
}) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [gender, setGender] = useState<"male" | "female">("male");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!date) return setError("ใส่วันเกิดก่อนนะ");
    if (!time) return setError("ใส่เวลาเกิดด้วย ยามเกิดเปลี่ยนเสาชั่วโมง");
    const err = await onCreated({ name, birth_date: date, birth_time: time, gender });
    if (err) return setError(err);
    setName("");
    setDate("");
    setTime("");
  }

  return (
    <Window title="SUMMON">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="s-name" className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
            NAME
          </label>
          <input
            id="s-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="ใส่ชื่อ หรือปล่อยว่างก็ได้"
            className="field px-2 py-2 text-[15px]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="s-date" className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
              BIRTH DATE
            </label>
            <input
              id="s-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="field px-2 py-2 text-[15px]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="s-time" className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
              BIRTH TIME
            </label>
            <input
              id="s-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required
              className="field px-2 py-2 text-[15px]"
            />
            <p className="m-0 text-[13px] text-ink-dim">เวลาไทย (UTC+7) เสมอ</p>
          </div>
        </div>

        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-1.5 p-0 font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
            GENDER
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(["male", "female"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGender(g)}
                aria-pressed={gender === g}
                className={`btn-pixel px-2 py-2 text-[13px] ${gender === g ? "btn-gold" : ""}`}
              >
                {g === "male" ? "MALE" : "FEMALE"}
              </button>
            ))}
          </div>
          <p className="m-0 text-[13px] text-ink-dim">ใช้กำหนดทิศทางต้าอวิ้นเท่านั้น</p>
        </fieldset>

        {error ? (
          <p role="alert" className="m-0 text-[14px] text-danger">
            {error}
          </p>
        ) : null}

        <button type="submit" disabled={busy} className="btn-pixel btn-gold px-3 py-2.5 text-[14px]">
          {busy ? "SUMMONING..." : "SUMMON CHARACTER"}
        </button>
      </form>
    </Window>
  );
}
