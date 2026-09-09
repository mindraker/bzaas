"use client";

import { useState } from "react";
import { PillarGrid } from "./PillarGrid";
import { ELEMENT_HEX } from "@/lib/ui";
import { TEN_GOD_TH } from "@/lib/bazi/tables";
import type { DaYunPillar, LiuNian } from "@/lib/bazi/types";

const HIT_STYLE: Record<string, { label: string; color: string }> = {
  clash: { label: "ชน", color: "#f04a35" },
  harmony: { label: "รวม", color: "#35c47a" },
  trine: { label: "สามประสาน", color: "#2a74e6" },
  harm: { label: "เบียด", color: "#f2b83f" },
};

function stageLabel(d: DaYunPillar): string {
  if (d.index === 0) return "ก่อนเข้าต้าอวิ้น";
  if (d.end_age <= 20) return "วัยเรียน";
  if (d.end_age <= 30) return "เริ่มงาน";
  if (d.end_age <= 45) return "ช่วงสร้างตัว";
  if (d.end_age <= 60) return "ช่วงเก็บเกี่ยว";
  return "ช่วงปลาย";
}

/**
 * Two views of the same ten-year run. The card strip mirrors the published chart
 * layout; the table below answers the question the strip cannot, which is what each
 * age range is actually for.
 */
export function LuckTimeline({ daYun, liuNian }: { daYun: DaYunPillar[]; liuNian: LiuNian }) {
  const current = daYun.find((d) => d.current);
  const [selected, setSelected] = useState<number>(current?.index ?? 0);
  const active = daYun.find((d) => d.index === selected) ?? daYun[0];

  return (
    <div className="flex flex-col gap-3">
      <div className="win-sunken p-2">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="m-0 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-ink-dim">
            LUCK PILLARS · 大運
          </h3>
          <p className="m-0 text-[13px] text-ink-dim">
            แถวบนคือลำต้น แถวล่างคือกิ่งและธาตุแฝง · กดเลือกช่วงเพื่อดูรายละเอียด
          </p>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="min-w-max">
            <div
              className="mb-1.5 grid gap-1.5"
              style={{ gridTemplateColumns: `repeat(${daYun.length}, 128px)` }}
            >
              {daYun.map((d) => (
                <button
                  key={d.index}
                  type="button"
                  onClick={() => setSelected(d.index)}
                  aria-pressed={d.index === selected}
                  className={`px-1 py-1 text-center font-[family-name:var(--font-ui)] text-[12px] leading-tight transition-colors ${
                    d.index === selected ? "text-gold" : "text-ink-dim hover:text-ink"
                  }`}
                >
                  <span className="block">
                    {String(d.start_month).padStart(2, "0")}.{d.start_year}
                  </span>
                  <span className="block text-[11px]">
                    {d.index === 0 ? "แรกเกิด" : `${d.start_age} ปี`}
                  </span>
                </button>
              ))}
            </div>

            <div style={{ width: daYun.length * 128 + (daYun.length - 1) * 6 }}>
              <PillarGrid
                size="sm"
                columns={daYun.map((d) => ({
                  caption: d.current ? "ตอนนี้" : d.index === 0 ? "เริ่มต้น" : `${d.start_age}-${d.end_age}`,
                  stem: d.stem,
                  branch: d.branch,
                  hidden: d.hidden_stems,
                  tenGod: d.stem_ten_god,
                  highlight: d.index === selected,
                }))}
              />
            </div>
          </div>
        </div>
      </div>

      {/* The age-range table: what each decade is for. */}
      <div className="win-sunken p-2">
        <h3 className="m-0 mb-2 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-ink-dim">
          ไล่ไทม์ไลน์ตามช่วงอายุ
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-[#3d4d94]">
                {["ช่วงอายุ", "ปี", "หลัก", "ดาว", "ธีม"].map((h) => (
                  <th
                    key={h}
                    className="px-2 py-1.5 font-[family-name:var(--font-ui)] text-[11px] font-semibold tracking-[0.14em] text-ink-dim"
                  >
                    {h.toUpperCase()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {daYun.map((d) => (
                <tr
                  key={d.index}
                  onClick={() => setSelected(d.index)}
                  aria-selected={d.index === selected}
                  className="cursor-pointer align-top border-b border-[#222f66] transition-colors"
                  style={{ background: d.index === selected ? "#1b2a66" : undefined }}
                >
                  <td className="px-2 py-1.5 text-[13px] whitespace-nowrap">
                    {d.current ? <span className="mr-1 text-gold">▶</span> : null}
                    {d.index === 0 ? `แรกเกิด-${d.end_age}` : `${d.start_age}-${d.end_age}`}
                    <span className="block text-[11px] text-ink-dim">{stageLabel(d)}</span>
                  </td>
                  <td className="px-2 py-1.5 font-[family-name:var(--font-ui)] text-[13px] whitespace-nowrap text-ink-dim">
                    {d.start_year}
                  </td>
                  <td className="px-2 py-1.5 text-[18px] leading-none whitespace-nowrap">
                    <span style={{ color: ELEMENT_HEX[d.stem_element] }}>{d.ganzhi_zh[0]}</span>
                    <span style={{ color: ELEMENT_HEX[d.branch_element] }}>{d.ganzhi_zh[1]}</span>
                  </td>
                  <td className="px-2 py-1.5 text-[12px] whitespace-nowrap text-ink-dim">
                    {d.stem_ten_god}
                    <span className="block">{d.branch_ten_god}</span>
                  </td>
                  <td className="px-2 py-1.5 text-[13px]">
                    <span className="text-ink">{d.theme.title}</span>
                    {d.hits.length ? (
                      <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
                        {d.hits.map((h) => (
                          <span
                            key={`${h.luck_branch}${h.natal_branch}${h.natal_pillar}`}
                            className="px-1 py-px font-[family-name:var(--font-ui)] text-[10px]"
                            style={{
                              color: HIT_STYLE[h.kind].color,
                              boxShadow: `inset 0 0 0 1px ${HIT_STYLE[h.kind].color}`,
                            }}
                          >
                            {h.luck_branch}
                            {h.natal_branch} {HIT_STYLE[h.kind].label}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail for whichever decade is selected. */}
      <div className="win-sunken flex flex-col gap-2 p-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <h3 className="m-0 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-ink-dim">
            {active.index === 0 ? "ช่วงแรกเกิด" : `ช่วง ${active.start_age}-${active.end_age} ปี`}
          </h3>
          <span className="text-[20px] leading-none">
            <span style={{ color: ELEMENT_HEX[active.stem_element] }}>{active.ganzhi_zh[0]}</span>
            <span style={{ color: ELEMENT_HEX[active.branch_element] }}>{active.ganzhi_zh[1]}</span>
          </span>
          <span className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
            {active.start_year}-{active.end_year}
          </span>
          {active.current ? (
            <span className="px-1.5 py-0.5 font-[family-name:var(--font-ui)] text-[11px] text-gold shadow-[inset_0_0_0_1px_#f5c542]">
              ตอนนี้
            </span>
          ) : null}
        </div>

        <p className="m-0 text-[15px] leading-relaxed text-gold">{active.theme.title}</p>
        <p className="m-0 text-[14px] leading-relaxed">{active.theme.detail}</p>
        <p className="m-0 text-[13px] leading-relaxed text-ink-dim">
          ลำต้น {active.stem.zh} ออกดาว {active.stem_ten_god} ({TEN_GOD_TH[active.stem_ten_god] ?? ""}) ·
          กิ่ง {active.branch.zh} ธาตุหลักออกดาว {active.branch_ten_god} (
          {TEN_GOD_TH[active.branch_ten_god] ?? ""}) · ธาตุแฝง{" "}
          {active.hidden_stems.map((h) => `${h.zh} ${h.ten_god}`).join(" · ")}
        </p>

        {active.hits.length ? (
          <ul className="m-0 list-none space-y-1 p-0">
            {active.hits.map((h) => (
              <li
                key={`${h.luck_branch}${h.natal_branch}${h.natal_pillar}`}
                className="text-[13px] leading-relaxed"
              >
                <span style={{ color: HIT_STYLE[h.kind].color }}>
                  {h.luck_branch}
                  {h.natal_branch} {HIT_STYLE[h.kind].label}
                </span>
                <span className="text-ink-dim"> · {h.note}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[13px] text-ink-dim">กิ่งของรอบนี้ไม่ชนไม่รวมกับเสาไหนในผัง เป็นรอบที่นิ่ง</p>
        )}
      </div>

      {/* Annual pillar for the year in progress. */}
      <div className="win-sunken flex flex-col gap-1.5 p-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <h3 className="m-0 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-ink-dim">
            ปีนี้ · 流年 {liuNian.year}
          </h3>
          <span className="text-[20px] leading-none">
            <span style={{ color: ELEMENT_HEX[liuNian.stem.element] }}>{liuNian.ganzhi_zh[0]}</span>
            <span style={{ color: ELEMENT_HEX[liuNian.branch.element] }}>{liuNian.ganzhi_zh[1]}</span>
          </span>
        </div>
        <p className="m-0 text-[15px] leading-relaxed text-gold">{liuNian.headline}</p>
        <p className="m-0 text-[14px] leading-relaxed">{liuNian.detail}</p>
      </div>
    </div>
  );
}
