"use client";
import { useState, type ReactNode } from "react";
import { translator, type Locale } from "@/lib/i18n";
import { api, postJson, refresh, useApi } from "@/lib/client";
import { Back, relTime } from "@/components/ui";
import ActionButton from "@/components/ActionButton";
import DemoBanner from "@/components/DemoBanner";
import Loading from "@/components/Loading";
import { IconCheck, IconChevron, IconHeart, IconLog, IconWatch } from "@/components/icons";

interface SourceRow { provider: string; status: string; last_sync_at: string | null; last_error: string | null; meta: unknown }
interface RunRow { provider: string; started_at: string; status: string; records: number; message: string | null }
interface DevicesData {
  isDemo: boolean; locale: Locale; sources: SourceRow[]; runs: RunRow[];
  garminKey: boolean; ingest: { env: boolean; createdAt: string | null }; ingestUrl: string;
  nutritionApps: { source: string; app: string | null; lastDate: string }[];
}
type Provider = "garmin" | "apple_health" | "myfitnesspal";

const GARMIN_KEY_URL = "https://connect.garmin.com/app/settings/personalApiToken";

/** Integrations (§25): one row per app with its real status; connecting happens here, no server settings needed. */
export default function DevicesPage() {
  const { data, error, reload } = useApi<DevicesData>("/view/devices");
  const [open, setOpen] = useState<Provider | null>(null);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const { locale, isDemo } = data;
  const t = translator(locale);
  const src = (p: string) => data.sources.find((x) => x.provider === p);
  const mfpSeen = data.nutritionApps.filter((a) => /myfitnesspal/i.test(a.app ?? "") || a.source === "garmin");

  const state = (p: Provider): { label: string; tone: "ok" | "err" | "off" } => {
    if (p === "myfitnesspal") {
      if (mfpSeen.length) return { label: t("mfpReceiving", { date: new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(mfpSeen[0].lastDate + "T12:00:00Z")) }), tone: "ok" };
      return { label: t("mfpNotSeen"), tone: "off" };
    }
    const x = src(p);
    const configured = p === "garmin" ? data.garminKey : Boolean(data.ingest.env || data.ingest.createdAt);
    if (x?.status === "error") return { label: t("errorState"), tone: "err" };
    if (x?.status === "connected") return { label: `${t("connected")} · ${relTime(x.last_sync_at ? new Date(x.last_sync_at).toISOString() : null, locale)}`, tone: "ok" };
    if (configured) return { label: t("waitingFirstData"), tone: "off" };
    return { label: t("notConnected"), tone: "off" };
  };

  const rows: { p: Provider; icon: ReactNode; name: string; what: string }[] = [
    { p: "garmin", icon: <IconWatch />, name: t("garmin"), what: t("garminWhat") },
    { p: "apple_health", icon: <IconHeart />, name: t("appleHealth"), what: t("appleWhat") },
    { p: "myfitnesspal", icon: <IconLog />, name: t("myFitnessPal"), what: t("mfpWhat") },
  ];

  return (
    <main className="page">
      <Back href="/profile" label={t("profileTitle")} />
      {isDemo && <DemoBanner />}
      <div className="screen-head" style={{ marginBlockStart: "var(--s3)" }}>
        <h1 className="title">{t("devicesTitle")}</h1>
        <div className="sub">{t("devicesSub")}</div>
      </div>

      <div className="list">
        {rows.map(({ p, icon, name, what }) => {
          const st = state(p);
          const expanded = open === p;
          return (
            <div key={p}>
              <button className="li" aria-expanded={expanded} aria-controls={`panel-${p}`} onClick={() => setOpen(expanded ? null : p)}>
                <span className="ico">{icon}</span>
                <span className="body">
                  <span className="t">{name}</span>
                  <span className="s" style={st.tone === "err" ? { color: "var(--error)" } : undefined}>{st.label}</span>
                </span>
                <span className="end">
                  {st.tone === "ok" && <span className="accent" aria-label={t("connected")}><IconCheck size={18} /></span>}
                  <span className={`chev${expanded ? " open" : ""}`}><IconChevron size={18} /></span>
                </span>
              </button>
              {expanded && (
                <div id={`panel-${p}`} className="panel">
                  <p className="small dim" style={{ marginBlockStart: 0 }}>{what}</p>
                  {p === "garmin" && <GarminPanel t={t} data={data} lastError={src("garmin")?.last_error ?? null} />}
                  {p === "apple_health" && <AppleHealthPanel t={t} data={data} />}
                  {p === "myfitnesspal" && <MfpPanel t={t} />}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <section className="section">
        <div className="section-head"><h2>{t("syncHistory")}</h2></div>
        <div className="list">
          {data.runs.length === 0 && <div className="empty">{t("noHistory")}</div>}
          {data.runs.slice(0, 8).map((r, i) => (
            <div className="li static" key={i}>
              <span className="body">
                <span className="t">{t(r.provider === "apple_health" ? "appleHealth" : r.provider === "myfitnesspal" ? "myFitnessPal" : r.provider === "fit_file" ? "fitFiles" : "garmin")}</span>
                <span className="s">{new Date(r.started_at).toLocaleString(locale === "he" ? "he-IL" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jerusalem" })}{r.message ? ` · ${r.message}` : ""}</span>
              </span>
              <span className="end xs" style={{ color: r.status === "ok" ? "var(--text-2)" : r.status === "error" ? "var(--error)" : "var(--warning)" }}>{t("records", { n: r.records })}</span>
            </div>
          ))}
        </div>
        <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{t("syncSchedule")}</p>
      </section>
    </main>
  );
}

type T = ReturnType<typeof translator>;

async function errorCode(res: Response | null): Promise<string> {
  if (!res) return "network";
  const j = await res.json().catch(() => ({}));
  return j.error ?? String(res.status);
}

function GarminPanel({ t, data, lastError }: { t: T; data: DevicesData; lastError: string | null }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (data.isDemo) return <p className="note">{t("demoNoConnect")}</p>;

  if (data.garminKey) {
    return (
      <>
        <p className="xs muted">{t("garminMetrics")}</p>
        {lastError && <p className="xs" style={{ color: "var(--error)" }}>{lastError}</p>}
        <div className="row" style={{ gap: "var(--s2)", flexWrap: "wrap" }}>
          <ActionButton url="/sync/garmin" label={t("syncNow")} busyLabel={t("syncing")} className="btn small" />
          <button className="btn small secondary" onClick={async () => {
            if (!window.confirm(t("disconnectConfirm"))) return;
            await api("/connect/garmin", { method: "DELETE" }).catch(() => null);
            refresh();
          }}>{t("disconnect")}</button>
        </div>
      </>
    );
  }

  return (
    <>
      <ol className="steps">
        <li>{t("garminStep1")} <a href={GARMIN_KEY_URL} target="_blank" rel="noreferrer" className="ltr">connect.garmin.com</a></li>
        <li>{t("garminStep2")}</li>
      </ol>
      <form className="stack" style={{ gap: "var(--s2)" }} onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setMsg(null);
        const res = await postJson("/connect/garmin", { apiKey: key.trim() }).catch(() => null);
        setBusy(false);
        if (res?.ok) { setKey(""); refresh(); return; }
        const code = await errorCode(res);
        setMsg(code === "garmin_key_rejected" || code === "invalid_key" ? t("garminKeyRejected") : t("garminUnavailable"));
      }}>
        <label className="field">
          <span className="sr-only">{t("garminKeyLabel")}</span>
          <input className="input ltr" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder={t("garminKeyLabel")} />
        </label>
        <button className="btn block" disabled={busy || key.trim().length < 16}>{busy ? t("connecting") : t("connect")}</button>
        {msg && <p className="xs" role="alert" style={{ color: "var(--error)", margin: 0 }}>{msg}</p>}
      </form>
      <p className="xs muted">{t("garminKeyPrivacy")}</p>
    </>
  );
}

function Copy({ value, label, t }: { value: string; label: string; t: T }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copy">
      <span className="xs muted">{label}</span>
      <code className="ltr">{value}</code>
      <button className="btn small secondary" onClick={async () => { await navigator.clipboard.writeText(value).catch(() => undefined); setDone(true); }}>{done ? t("copied") : t("copy")}</button>
    </div>
  );
}

function AppleHealthPanel({ t, data }: { t: T; data: DevicesData }) {
  const [created, setCreated] = useState<{ token: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (data.isDemo) return <p className="note">{t("demoNoConnect")}</p>;
  const has = Boolean(data.ingest.env || data.ingest.createdAt);

  const create = async () => {
    if (has && !window.confirm(t("newTokenConfirm"))) return;
    setBusy(true); setMsg(null);
    const res = await postJson("/connect/apple-health").catch(() => null);
    setBusy(false);
    if (!res?.ok) { setMsg(await errorCode(res)); return; }
    setCreated(await res.json());
  };

  return (
    <>
      {created && (
        <div className="stack" style={{ gap: "var(--s2)" }}>
          <Copy t={t} label={t("ahUrl")} value={created.url} />
          <Copy t={t} label={t("ahHeader")} value={`Bearer ${created.token}`} />
          <p className="xs" style={{ color: "var(--warning)", margin: 0 }}>{t("tokenOnce")}</p>
        </div>
      )}
      <ol className="steps">
        <li>{t("ahStep1")}</li>
        <li>{t("ahStep2")}</li>
        <li>{t("ahStep3")}</li>
        <li>{t("ahStep4")}</li>
      </ol>
      <p className="xs muted">{t("appleMetrics")}</p>
      <div className="row" style={{ gap: "var(--s2)", flexWrap: "wrap" }}>
        <button className="btn small" disabled={busy} onClick={create}>{has ? t("newToken") : t("createConnection")}</button>
        {has && !data.ingest.env && (
          <button className="btn small secondary" onClick={async () => {
            if (!window.confirm(t("disconnectConfirm"))) return;
            await api("/connect/apple-health", { method: "DELETE" }).catch(() => null);
            setCreated(null);
            refresh();
          }}>{t("disconnect")}</button>
        )}
      </div>
      {msg && <p className="xs" role="alert" style={{ color: "var(--error)" }}>{msg}</p>}
    </>
  );
}

function MfpPanel({ t }: { t: T }) {
  return (
    <>
      <ol className="steps">
        <li>{t("mfpStep1")}</li>
        <li>{t("mfpStep2")}</li>
        <li>{t("mfpStep3")}</li>
      </ol>
      <p className="xs muted">{t("mfpNoApi")}</p>
    </>
  );
}
