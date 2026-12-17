"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useI18n } from "@/components/I18n";
import type { Modifier } from "@/lib/types";

const OPTIONS: Modifier[] = ["only_run", "only_lift", "both", "short_30", "tired", "great", "legs_sore", "no_gym", "rest_day"];
const EXCLUSIVE: Modifier[][] = [["only_run", "only_lift", "both", "rest_day"], ["tired", "great"]];

export default function Modify({ initial, pain }: { initial: Modifier[]; pain: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const [mods, setMods] = useState<Modifier[]>(initial);
  const [painOn, setPain] = useState(pain);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  async function send(next: Modifier[], nextPain: boolean) {
    setMods(next);
    setPain(nextPain);
    setError(false);
    if ("vibrate" in navigator) navigator.vibrate?.(8);
    const res = await fetch("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ modifiers: next, painOrIllness: nextPain }) });
    if (!res.ok) { setError(true); return; }
    start(() => router.refresh());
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
    <div className="card tight" aria-busy={pending}>
      <div className="card-title"><h2>{t("modify")}</h2>{pending && <span className="xs muted">{t("updating")}</span>}</div>
      <div className="row wrap" role="group" aria-label={t("modify")}>
        {OPTIONS.map((m) => (
          <button key={m} className="chip" aria-pressed={mods.includes(m)} onClick={() => toggle(m)} disabled={pending}>{t(`mod_${m}`)}</button>
        ))}
        <button className="chip danger" aria-pressed={painOn} onClick={() => send(mods, !painOn)} disabled={pending}>{t("painToggle")}</button>
      </div>
      {error && <p className="xs" style={{ color: "var(--bad)", marginBlockEnd: 0 }}>{t("error")}</p>}
    </div>
  );
}
