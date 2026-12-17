"use client";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { translator } from "@/lib/i18n";
import { IconBack, IconChevron } from "./icons";

export function relTime(iso: string | null, locale: Locale): string {
  const t = translator(locale);
  if (!iso) return t("neverSynced");
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  const when = mins < 2 ? t("justNow") : mins < 60 ? t("minutesAgo", { n: mins }) : mins < 48 * 60 ? t("hoursAgo", { n: Math.round(mins / 60) }) : t("daysAgo", { n: Math.round(mins / 1440) });
  return t("syncedAgo", { t: when });
}

/** Small circular readiness indicator, with the pulse mark from the reference in its centre. */
export function Ring({ value, size = 64, stroke = 5, children }: { value: number | null; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value)) / 100;
  return (
    <span className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        {value !== null && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} />}
      </svg>
      {children && <span className="ring-c" aria-hidden="true">{children}</span>}
    </span>
  );
}

export function Bar({ value, max, thick }: { value: number | null; max: number; thick?: boolean }) {
  const pct = value === null || max <= 0 ? 0 : Math.min(100, (value / max) * 100);
  return <div className={`bar${thick ? " thick" : ""}`} role="presentation"><span style={{ width: `${pct}%` }} /></div>;
}

export function Section({ title, meta, children, id }: { title: React.ReactNode; meta?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section className="section" aria-labelledby={id}>
      <div className="section-head"><h2 id={id}>{title}</h2>{meta}</div>
      {children}
    </section>
  );
}

/** A flat list row: icon, title, subtitle, trailing value, chevron. A link, a button, or static. */
export function Row({ href, onClick, icon, accentIcon, title, sub, end, chevron = true, kind }: {
  href?: string; onClick?: () => void; icon?: React.ReactNode; accentIcon?: boolean; title: React.ReactNode; sub?: React.ReactNode; end?: React.ReactNode; chevron?: boolean; kind?: string;
}) {
  const inner = (
    <>
      {icon && <span className={`ico${accentIcon ? " accent" : ""}`}>{icon}</span>}
      <span className="body">
        {kind && <span className="kind">{kind}</span>}
        <span className="t">{title}</span>
        {sub && <span className="s">{sub}</span>}
      </span>
      {end !== undefined && <span className="end">{end}</span>}
      {(href || onClick) && chevron && <span className="chev"><IconChevron size={18} /></span>}
    </>
  );
  if (href) return <Link href={href} className="li">{inner}</Link>;
  if (onClick) return <button type="button" className="li" onClick={onClick}>{inner}</button>;
  return <div className="li static">{inner}</div>;
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Back({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="back"><IconBack size={20} />{label}</Link>;
}

/**
 * Line chart with honest scales: the axis spans the data range (with a small margin), labels show min and max,
 * no smoothing, every point is a real value. RTL pages still read time left to right, as charts conventionally do.
 */
export function LineChart({ points, format, height = 120, invert = false }: { points: { date: string; value: number }[]; format: (v: number) => string; height?: number; invert?: boolean }) {
  const w = 320, h = height, padL = 4, padR = 44, padT = 10, padB = 20;
  if (points.length === 0) return null;
  const vals = points.map((p) => p.value);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const x = (i: number) => padL + (points.length === 1 ? (w - padL - padR) / 2 : (i / (points.length - 1)) * (w - padL - padR));
  // For pace, faster (smaller) is drawn higher.
  const y = (v: number) => {
    const f = (v - min) / span;
    return padT + (invert ? f : 1 - f) * (h - padT - padB);
  };
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  const fmtDate = (s: string) => `${Number(s.slice(8, 10))}.${Number(s.slice(5, 7))}`;
  return (
    <svg className="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${format(points[0].value)} → ${format(points[points.length - 1].value)}`} style={{ direction: "ltr" }}>
      <line className="grid" x1={padL} x2={w - padR} y1={y(max)} y2={y(max)} />
      <line className="grid" x1={padL} x2={w - padR} y1={y(min)} y2={y(min)} />
      <text x={w - padR + 6} y={y(max) + 4}>{format(max)}</text>
      <text x={w - padR + 6} y={y(min) + 4}>{format(min)}</text>
      <path className="line" d={d} />
      {points.length <= 40 && points.map((p, i) => <circle key={i} className="pt" cx={x(i)} cy={y(p.value)} r={2.2} />)}
      <text x={padL} y={h - 4}>{fmtDate(points[0].date)}</text>
      {points.length > 1 && <text x={w - padR} y={h - 4} textAnchor="end">{fmtDate(points[points.length - 1].date)}</text>}
    </svg>
  );
}

export function fmtDuration(totalMin: number, t: ReturnType<typeof translator>): string {
  const h = Math.floor(totalMin / 60), m = Math.round(totalMin % 60);
  return h ? `${h}${t("hShort")} ${m}${t("mShort")}` : `${m} ${t("minutes")}`;
}

export function fmtPace(secPerKm: number): string {
  const m = Math.floor(secPerKm / 60), s = Math.round(secPerKm % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
