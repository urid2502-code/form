"use client";
import { useI18n } from "./I18n";
import { refresh, setDemoMode } from "@/lib/client";

export default function DemoBanner() {
  const { t } = useI18n();
  return (
    <div className="banner demo" role="status">
      <span>{t("demoBanner")}</span>
      <button className="btn small secondary" onClick={() => { setDemoMode(false); refresh(); }}>
        {t("exitDemo")}
      </button>
    </div>
  );
}
