"use client";
import { useState, useTransition } from "react";
import { useI18n } from "@/components/I18n";
import type { Modifier } from "@/lib/types";
import { postJson, refresh } from "@/lib/client";

const OPTIONS: Modifier[] = ["only_run", "only_lift", "both", "short_30", "tired", "great", "legs_sore", "no_gym", "rest_day"];
const EXCLUSIVE: Modifier[][] = [["only_run", "only_lift", "both", "rest_day"], ["tired", "great"]];

export default function Modify({ initial, pain }: { initial: Modifier[]; pain: boolean }) {
  const { t } = useI18n();
  const [mods, setMods] = useState<Modifier[]>(initial);
  const [painOn, setPain] = useState(pain);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  async function send(next: Modifier[], nextPain: boolean) {
    setMods(next);
    setPain(nextPain);
    setError(false);
    if ("vibrate" in navigator) navigator.vibrate?.(8);
    const res = await postJson("/plan", { modifiers: next, painOrIllness: nextPain }).catch(() => null);
    if (!res || !res.ok) { setError(true); return; }
    start(() => refresh());
  }

  function toggle(m: Modifier) {
    let next = mods.includes(m) ? mods.filter((x) => x !== m) : [...mods, m];
    if (!mods.includes(m)) {
      const group = EXCLUSIVE.find((g) => g.includes(m));
      if (group) next = next.filter((x) => x === m || !group.includes(x));
    }
    void send(next, painOn);
  }

  return (
    <section className="section" aria-busy={pending} aria-labelledby="adjust">
      <div className="section-head"><h2 id="adjust">{t("modify")}</h2>{pending && <span className="meta">{t("updating")}</span>}</div>
      <div className="chips" role="group" aria-label={t("modify")}>
        {OPTIONS.map((m) => (
          <button key={m} className="chip" aria-pressed={mods.includes(m)} onClick={() => toggle(m)} disabled={pending}>{t(`mod_${m}`)}</button>
        ))}
        <button className="chip danger" aria-pressed={painOn} onClick={() => send(mods, !painOn)} disabled={pending}>{t("painToggle")}</button>
      </div>
      {error && <p className="xs" style={{ color: "var(--error)", marginBlockStart: "var(--s2)" }}>{t("error")}</p>}
    </section>
  );
}
