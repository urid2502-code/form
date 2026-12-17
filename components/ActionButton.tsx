"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** A button that POSTs to an endpoint and refreshes the page. */
export default function ActionButton({ url, body, label, busyLabel, className = "btn small", confirmText }: { url: string; body?: unknown; label: string; busyLabel?: string; className?: string; confirmText?: string }) {
  const router = useRouter();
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
          const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
          setBusy(false);
          if (!res.ok) {
            const j = await res.json().catch(() => ({}));
            setMsg(j.message ?? j.error ?? String(res.status));
          }
          start(() => router.refresh());
        }}
      >
        {busy || pending ? busyLabel ?? label : label}
      </button>
      {msg && <span className="xs" style={{ color: "var(--bad)" }}>{msg}</span>}
    </span>
  );
}
