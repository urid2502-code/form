"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "./I18n";

export default function Upload({ url, accept, label }: { url: string; accept: string; label: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <label className="btn small ghost" style={{ cursor: "pointer", alignSelf: "flex-start" }}>
        {busy ? t("syncing") : label}
        <input type="file" multiple accept={accept} className="sr-only" disabled={busy} onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          if (!files.length) return;
          setBusy(true);
          setMsg(null);
          const fd = new FormData();
          files.forEach((f) => fd.append("files", f));
          try {
            const r = await fetch(url, { method: "POST", body: fd });
            const j = await r.json();
            setMsg((j.results ?? []).map((x: { status: string; records: number; message?: string }) => x.message ?? `${x.status}: ${t("records", { n: x.records })}`).join(" · ") || j.error);
          } catch { setMsg(t("error")); }
          setBusy(false);
          router.refresh();
        }} />
      </label>
      {msg && <span className="xs muted">{msg}</span>}
    </div>
  );
}
