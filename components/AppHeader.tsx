"use client";
import Link from "next/link";
import Wordmark from "./Wordmark";
import { useI18n } from "./I18n";
import { useMe } from "./AppShell";
import { IconBell } from "./icons";

/** form. on the leading side; notifications and profile on the trailing side. */
export default function AppHeader() {
  const { t } = useI18n();
  const me = useMe();
  const initial = (me?.name ?? "").trim().charAt(0).toUpperCase() || "·";
  return (
    <header className="appbar">
      <Link href="/" aria-label="form." className="tap"><Wordmark size={24} /></Link>
      <div className="actions">
        <Link href="/notifications" className="iconbtn" aria-label={me?.alerts ? t("notificationsCount", { n: me.alerts }) : t("notifications")}>
          <IconBell />
          {me?.alerts ? <span className="badge-dot" /> : null}
        </Link>
        <Link href="/profile" className="iconbtn" aria-label={t("profileTitle")}>
          <span className="avatar-btn">{initial}</span>
        </Link>
      </div>
    </header>
  );
}
