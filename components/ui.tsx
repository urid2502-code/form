import type { Locale } from "@/lib/i18n";
import { translator } from "@/lib/i18n";

export function relTime(iso: string | null, locale: Locale): string {
  const t = translator(locale);
  if (!iso) return t("neverSynced");
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  const when = mins < 2 ? t("justNow") : mins < 60 ? t("minutesAgo", { n: mins }) : mins < 48 * 60 ? t("hoursAgo", { n: Math.round(mins / 60) }) : t("daysAgo", { n: Math.round(mins / 1440) });
  return t("syncedAgo", { t: when });
}

export function Ring({ value, color, size = 108, stroke = 9 }: { value: number | null; color: string; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value)) / 100;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} />
    </svg>
  );
}

/** Sparkline: drawn in data order, mirrored for RTL by the page direction. */
export function Spark({ points, color, dir }: { points: { date: string; value: number }[]; color: string; dir: "rtl" | "ltr" }) {
  if (points.length < 2) return <div className="spark" />;
  const w = 120, h = 34, pad = 3;
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  const xy = points.map((p, i) => {
    const x = pad + (i / (points.length - 1)) * (w - 2 * pad);
    return [dir === "rtl" ? w - x : x, h - pad - ((p.value - min) / span) * (h - 2 * pad)];
  });
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = xy[xy.length - 1];
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={2.4} fill={color} />
    </svg>
  );
}

export function statusColor(status: string): string {
  return status === "high" ? "var(--good)" : status === "moderate" ? "var(--info)" : status === "low" ? "var(--warn)" : status === "very_low" ? "var(--bad)" : "var(--muted)";
}
