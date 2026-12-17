"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/components/I18n";

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <main className="page" style={{ display: "grid", placeItems: "center", minHeight: "100dvh", paddingBlockEnd: 40 }}>
      <form className="card stack" style={{ width: "100%", maxWidth: 380 }} onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }) });
        setBusy(false);
        if (r.ok) router.replace("/"); else setErr(r.status === 503 ? t("setupNeeded") : t("wrongPassword"));
      }}>
        <img src="/icon.svg" alt="FORM" width={48} height={48} style={{ borderRadius: 12 }} />
        <h1 style={{ margin: "8px 0 0", fontSize: 22 }}>{t("loginTitle")}</h1>
        <div className="field">
          <label htmlFor="pw">{t("password")}</label>
          <input id="pw" className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        {err && <p className="xs" style={{ color: "var(--bad)", margin: 0 }}>{err}</p>}
        <button className="btn block" disabled={!pw || busy}>{t("login")}</button>
      </form>
    </main>
  );
}
