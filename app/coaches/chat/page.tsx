"use client";
import { useEffect, useRef, useState } from "react";
import { translator, type Locale } from "@/lib/i18n";
import { api, postJson } from "@/lib/client";
import Loading from "@/components/Loading";
import { Back } from "@/components/ui";
import { useQueryParam } from "@/components/useQueryParam";
import { IconSend } from "@/components/icons";

interface Msg { role: "user" | "coach"; content: string; at?: string }
interface ChatData { isDemo: boolean; locale: Locale; messages: Msg[]; chatAvailable: boolean }

function Chat({ coach }: { coach: string }) {
  const [data, setData] = useState<ChatData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api(`/coaches/chat?coach=${encodeURIComponent(coach)}`).then(async (r) => {
      if (!r.ok) { setError(String(r.status)); return; }
      setData((await r.json()) as ChatData);
    }).catch(() => setError("network"));
  }, [coach]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [data?.messages.length, busy]);

  if (!data) return <Loading error={error} />;
  const t = translator(data.locale);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const msg = text.trim();
    if (!msg || busy || !data) return;
    setBusy(true);
    setNotice(null);
    setText("");
    setData({ ...data, messages: [...data.messages, { role: "user", content: msg }] });
    const r = await postJson("/coaches/chat", { coach, text: msg }).catch(() => null);
    const j = r ? ((await r.json().catch(() => ({}))) as { ok?: boolean; reply?: string; reason?: string }) : { ok: false, reason: "failed" };
    setBusy(false);
    if (j.ok && j.reply) setData((d) => (d ? { ...d, messages: [...d.messages, { role: "coach", content: j.reply! }] } : d));
    else setNotice(t(`chatOff_${j.reason ?? "failed"}`));
  }

  return (
    <main className="page bare">
      <Back href="/coaches" label={t("tabCoaches")} />
      <div className="screen-head" style={{ marginBlockStart: "var(--s2)" }}>
        <h1 className="title" style={{ fontSize: 22 }}>{t(`coach_${coach}_name`)}</h1>
        <div className="sub">{t(`coach_${coach}_desc`)}</div>
      </div>
      <div className="chat" aria-live="polite">
        {data.messages.length === 0 && <p className="note">{data.chatAvailable ? t("chatEmpty") : t("chatOff_not_configured")}</p>}
        {data.messages.map((m, i) => <div key={i} className={`msg ${m.role}`}>{m.content}</div>)}
        {busy && <div className="msg coach" aria-label={t("loading")}>···</div>}
        {notice && <p className="note" role="status">{notice}</p>}
        <p className="note">{t("chatNoChange")}</p>
        <div ref={end} />
      </div>
      <div className="composer">
        <form onSubmit={send}>
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("messagePlaceholder")} aria-label={t("messagePlaceholder")} maxLength={1000} disabled={!data.chatAvailable} />
          <button className="send" aria-label={t("send")} disabled={!text.trim() || busy || !data.chatAvailable}><IconSend size={20} /></button>
        </form>
      </div>
    </main>
  );
}

export default function ChatPage() {
  const c = useQueryParam("c");
  if (c === undefined) return null;
  return <Chat coach={["form", "pace", "atlas", "fuel", "reset"].includes(c ?? "") ? c! : "form"} />;
}
