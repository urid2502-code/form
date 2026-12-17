"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/I18n";
import { appPath, auth, signInWithGoogle } from "@/lib/client";

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const configured = Boolean(auth());

  useEffect(() => {
    setDenied(new URLSearchParams(window.location.search).has("denied"));
  }, []);

  return (
    <main className="page" style={{ display: "grid", placeItems: "center", minHeight: "100dvh", paddingBlockEnd: 40 }}>
      <div className="card stack" style={{ width: "100%", maxWidth: 380 }}>
        <img src={appPath("/icon.svg")} alt="FORM" width={48} height={48} style={{ borderRadius: 12 }} />
        <h1 style={{ margin: "8px 0 0", fontSize: 22 }}>{t("loginTitle")}</h1>
        {denied && <p className="xs" style={{ color: "var(--bad)", margin: 0 }}>{t("accountDenied")}</p>}
        {configured ? (
          <button className="btn block" disabled={busy} onClick={async () => { setBusy(true); await signInWithGoogle(); }}>
            {t("continueWithGoogle")}
          </button>
        ) : (
          <>
            <p className="small muted" style={{ margin: 0 }}>{t("localNoLogin")}</p>
            <button className="btn block" onClick={() => router.replace("/")}>{t("tabToday")}</button>
          </>
        )}
      </div>
    </main>
  );
}
