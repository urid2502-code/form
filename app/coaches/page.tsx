"use client";
import { translator, type Locale } from "@/lib/i18n";
import { useApi } from "@/lib/client";
import AppHeader from "@/components/AppHeader";
import DemoBanner from "@/components/DemoBanner";
import Loading from "@/components/Loading";
import { Row, Section } from "@/components/ui";
import { IconBook, IconClock, IconHead, IconLift, IconLog, IconMoon, IconRun } from "@/components/icons";

interface CoachesData { isDemo: boolean; locale: Locale; coachMessage: string; headline: string; notes: { coach: string; note: string }[]; engine: string; chatAvailable: boolean }

const COACHES = [
  { id: "form", icon: <IconHead /> },
  { id: "pace", icon: <IconRun /> },
  { id: "atlas", icon: <IconLift /> },
  { id: "fuel", icon: <IconLog /> },
  { id: "reset", icon: <IconMoon /> },
] as const;

export default function CoachesPage() {
  const { data, error, reload } = useApi<CoachesData>("/view/coaches");
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = translator(data.locale);
  return (
    <main className="page">
      <AppHeader />
      {data.isDemo && <DemoBanner />}
      <div className="screen-head"><h1 className="title">{t("coachesTitle")}</h1></div>

      <section aria-labelledby="rec">
        <div className="eyebrow" id="rec">{t("latestRec")}</div>
        <p className="quote" style={{ marginBlockStart: "var(--s2)" }}>{data.coachMessage}</p>
        <p className="note" style={{ marginBlockStart: "var(--s2)" }}>{data.headline}</p>
      </section>

      <Section id="team" title={t("tabCoaches")}>
        <div className="list">
          {COACHES.map((c) => (
            <Row key={c.id} href={`/coaches/chat?c=${c.id}`} icon={c.icon} accentIcon={c.id === "form"} title={t(`coach_${c.id}_name`)} sub={t(`coach_${c.id}_desc`)} />
          ))}
        </div>
      </Section>

      {data.notes.length > 0 && (
        <Section id="notes" title={t("teamNotes")}>
          <div className="list">
            {data.notes.map((n, i) => <Row key={i} title={t(`coach_${n.coach}_name`)} sub={n.note} />)}
          </div>
        </Section>
      )}

      <Section id="more" title={t("moreFromTeam")}>
        <div className="list">
          <Row href="/coaches/weekly" icon={<IconClock />} title={t("weeklyTitle")} sub={t("weeklySub")} />
          <Row href="/coaches/research" icon={<IconBook />} title={t("research")} sub={t("researchSub")} />
        </div>
      </Section>
    </main>
  );
}
