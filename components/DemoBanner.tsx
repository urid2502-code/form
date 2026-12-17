"use client";
import { useRouter } from "next/navigation";
import { useI18n } from "./I18n";

export default function DemoBanner() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <div className="banner demo" role="status">
      <span>{t("demoBanner")}</span>
      <button className="btn small secondary" onClick={async () => { await fetch("/api/mode", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "real" }) }); router.refresh(); }}>
        {t("exitDemo")}
      </button>
    </div>
  );
}
