"use client";
import { useEffect, useState } from "react";
import { api, postJson, refresh } from "@/lib/client";
import { useI18n } from "./I18n";
import type { CheckIn as CheckInData } from "@/lib/types";

type ScaleKey = "energy" | "soreness" | "stress" | "motivation" | "sleepQuality";
const SCALES: ScaleKey[] = ["energy", "sleepQuality", "soreness", "stress", "motivation"];
const TIMES = [20, 30, 45, 60, 90];

/** One-tap check-in: each answer saves on tap and the plan recalculates. Tapping the same answer again clears it. */
export default function CheckIn() {
  const { t } = useI18n();
  const [c, setC] = useState<Partial<CheckInData> | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api("/checkin").then((r) => r.json()).then((j: { checkin: CheckInData | null }) => setC(j.checkin ?? {})).catch(() => setC({}));
  }, []);

  async function set(patch: Partial<CheckInData>) {
    setC((x) => ({ ...(x ?? {}), ...patch }));
    setSaved(false);
    if ("vibrate" in navigator) navigator.vibrate?.(8);
    const r = await postJson("/plan", patch).catch(() => null);
    if (r?.ok) { setSaved(true); refresh(); }
  }

  if (!c) return null;
  return (
    <section className="section" aria-labelledby="checkin">
      <div className="section-head"><h2 id="checkin">{t("checkin")}</h2><span className="meta">{saved ? t("checkinSaved") : ""}</span></div>
      <p className="note" style={{ marginBlockEnd: "var(--s3)" }}>{t("checkinSub")}</p>
      <div className="stack" style={{ gap: "var(--s4)" }}>
        {SCALES.map((k) => (
          <div key={k} role="group" aria-label={t(k)}>
            <div className="row between xs muted" style={{ marginBlockEnd: 6 }}>
              <span style={{ color: "var(--text-2)", fontSize: "var(--t-secondary)" }}>{t(k)}</span>
              <span>1 {t("low")} · 5 {t("high")}</span>
            </div>
            <div className="scale">
              {[1, 2, 3, 4, 5].map((v) => (
                <button key={v} type="button" aria-pressed={c[k] === v} aria-label={`${t(k)} ${v}`} onClick={() => set({ [k]: c[k] === v ? null : v })}>{v}</button>
              ))}
            </div>
          </div>
        ))}
        <div role="group" aria-label={t("timeToday")}>
          <div className="small dim" style={{ marginBlockEnd: 6 }}>{t("timeToday")}</div>
          <div className="chips">
            {TIMES.map((m) => (
              <button key={m} type="button" className="chip" aria-pressed={c.timeMin === m} onClick={() => set({ timeMin: c.timeMin === m ? null : m })}><span className="ltr">{m}</span> {t("minutes")}</button>
            ))}
          </div>
        </div>
        <div className="chips">
          <button type="button" className="chip danger" aria-pressed={Boolean(c.painOrIllness)} onClick={() => set({ painOrIllness: !c.painOrIllness })}>{t("painToggle")}</button>
        </div>
      </div>
    </section>
  );
}
