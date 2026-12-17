"use client";
import { useState, useTransition } from "react";
import { postJson, refresh } from "@/lib/client";

/** A button that POSTs to an API endpoint and reloads the views. */
export default function ActionButton({ url, body, label, busyLabel, className = "btn small", confirmText }: { url: string; body?: unknown; label: string; busyLabel?: string; className?: string; confirmText?: string }) {
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="row">
      <button
        className={className}
        disabled={busy || pending}
        onClick={async () => {
          if (confirmText && !window.confirm(confirmText)) return;
          setBusy(true);
          setMsg(null);
          const res = await postJson(url, body).catch(() => null);
          setBusy(false);
          if (!res || !res.ok) {
            const j = res ? await res.json().catch(() => ({})) : {};
            setMsg(j.message ?? j.error ?? String(res?.status ?? "network"));
          }
          start(() => refresh());
        }}
      >
        {busy || pending ? busyLabel ?? label : label}
      </button>
      {msg && <span className="xs" style={{ color: "var(--bad)" }}>{msg}</span>}
    </span>
  );
}
