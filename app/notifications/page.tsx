"use client";
import { translator, type Locale } from "@/lib/i18n";
import { useApi } from "@/lib/client";
import Loading from "@/components/Loading";
import { Back, Row } from "@/components/ui";
import { IconHead, IconLog, IconSync } from "@/components/icons";

interface Item { kind: "onboarding" | "targets" | "sync_error"; provider?: string; detail?: string | null; kcal?: number }

export default function NotificationsPage() {
  const me = useApi<{ locale: Locale }>("/me");
  const { data, error, reload } = useApi<{ items: Item[] }>("/view/notifications");
  if (!data || !me.data) return <Loading error={error ?? me.error} onRetry={reload} />;
  const t = translator(me.data.locale);
  const provider = (p?: string) => (p === "apple_health" ? t("appleHealth") : p === "myfitnesspal" ? t("myFitnessPal") : p === "fit_file" ? t("fitFiles") : t("garmin"));
  return (
    <main className="page">
      <Back href="/" label={t("tabToday")} />
      <div className="screen-head" style={{ marginBlockStart: "var(--s3)" }}><h1 className="title">{t("notifications")}</h1></div>
      <div className="list">
        {data.items.length === 0 && <div className="empty">{t("noNotifications")}</div>}
        {data.items.map((n, i) =>
          n.kind === "onboarding" ? <Row key={i} href="/onboarding" icon={<IconHead />} accentIcon title={t("n_onboarding")} sub={t("setupCoachingSub")} />
          : n.kind === "targets" ? <Row key={i} href="/log" icon={<IconLog />} title={t("n_targets", { v: n.kcal ?? "" })} />
          : <Row key={i} href="/devices" icon={<IconSync />} title={t("n_sync_error", { p: provider(n.provider) })} sub={n.detail ?? undefined} />,
        )}
      </div>
    </main>
  );
}
