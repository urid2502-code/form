import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db, session } from "@/lib/server";
import { getSources, getUser, recentSyncRuns } from "@/lib/store";
import { translator, type Locale } from "@/lib/i18n";
import { relTime } from "@/components/ui";
import ActionButton from "@/components/ActionButton";
import Upload from "@/components/Upload";
import DemoBanner from "@/components/DemoBanner";

export const dynamic = "force-dynamic";

export default async function DevicesPage() {
  const s = await session();
  if (!s) redirect("/login");
  const d = await db();
  const user = await getUser(d, s.userId);
  const locale = (user?.locale === "en" ? "en" : "he") as Locale;
  const t = translator(locale);
  const sources = await getSources(d, s.userId);
  const runs = await recentSyncRuns(d, s.userId);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const src = (p: string) => sources.find((x) => x.provider === p);
  const garminKey = Boolean(process.env.GARMIN_PERSONAL_API_KEY);
  const ingestReady = Boolean(process.env.INGEST_TOKEN);

  const Status = ({ p }: { p: string }) => {
    const x = src(p);
    const st = x?.status ?? "not_connected";
    return (
      <div className="row" style={{ gap: 8 }}>
        <span className={`badge ${st === "connected" ? "good" : st === "error" ? "bad" : ""}`}>{st === "connected" ? t("connected") : st === "error" ? t("errorState") : t("notConnected")}</span>
        <span className="xs muted">{relTime(x?.last_sync_at ? new Date(x.last_sync_at).toISOString() : null, locale)}</span>
      </div>
    );
  };

  return (
    <main className="page stack">
      {s.isDemo && <DemoBanner />}
      <header className="header"><h1>{t("devicesTitle")}</h1></header>

      <section className="card">
        <div className="card-title"><h2>{t("garmin")}</h2><Status p="garmin" /></div>
        <p className="small" style={{ marginBlockStart: 0 }}>{t("garminHow")}</p>
        <p className="xs muted">{t("garminMetrics")}</p>
        <p className="xs muted">{t("garminMissing")}</p>
        {src("garmin")?.last_error && <p className="xs" style={{ color: "var(--bad)" }}>{src("garmin")!.last_error}</p>}
        {!s.isDemo && <ActionButton url="/api/sync/garmin" label={t("syncNow")} busyLabel={t("syncing")} className={garminKey ? "btn small" : "btn small secondary"} />}
      </section>

      <section className="card">
        <div className="card-title"><h2>{t("appleHealth")}</h2><Status p="apple_health" /></div>
        <p className="small" style={{ marginBlockStart: 0 }}>{t("appleHow")}</p>
        <code className="xs" style={{ display: "block", padding: 10, background: "var(--surface-2)", borderRadius: 10, direction: "ltr", wordBreak: "break-all", whiteSpace: "pre-wrap" }}>
          POST {origin}/api/ingest/apple-health{"\n"}Authorization: Bearer {ingestReady ? "<INGEST_TOKEN>" : "(set INGEST_TOKEN on the server)"}
        </code>
        <p className="xs muted">{t("appleMetrics")}</p>
        {((src("apple_health")?.meta as { sourceApps?: string[] })?.sourceApps?.length ?? 0) > 0 && (
          <p className="xs muted">{t("via", { v: ((src("apple_health")!.meta as { sourceApps: string[] }).sourceApps).join(", ") })}</p>
        )}
      </section>

      <section className="card">
        <div className="card-title"><h2>{t("myFitnessPal")}</h2><Status p="myfitnesspal" /></div>
        <p className="small" style={{ marginBlockStart: 0 }}>{t("mfpHow")}</p>
        <p className="xs muted">{t("mfpMetrics")}</p>
        <p className="xs muted">{t("mfpMissing")}</p>
        {!s.isDemo && <Upload url="/api/import/mfp" accept=".csv,text/csv" label={t("uploadCsv")} />}
      </section>

      <section className="card">
        <div className="card-title"><h2>{t("fitFiles")}</h2><Status p="fit_file" /></div>
        <p className="xs muted" style={{ marginBlockStart: 0 }}>{t("fitHow")}</p>
        {!s.isDemo && <Upload url="/api/import/fit" accept=".fit" label={t("uploadFit")} />}
      </section>

      <section className="card">
        <div className="card-title"><h2>{t("syncHistory")}</h2></div>
        {runs.length === 0 && <p className="small muted" style={{ margin: 0 }}>{t("noHistory")}</p>}
        {runs.map((r, i) => (
          <div className="ex" key={i}>
            <span>{t(r.provider === "apple_health" ? "appleHealth" : r.provider === "myfitnesspal" ? "myFitnessPal" : r.provider === "fit_file" ? "fitFiles" : "garmin")} <span className="xs muted">· {new Date(r.started_at).toLocaleString(locale === "he" ? "he-IL" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jerusalem" })}</span>{r.message ? <div className="xs muted">{r.message}</div> : null}</span>
            <span className={`badge ${r.status === "ok" ? "good" : r.status === "error" ? "bad" : "warn"}`}>{t("records", { n: r.records })}</span>
          </div>
        ))}
      </section>
    </main>
  );
}
