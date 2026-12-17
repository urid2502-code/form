"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "./I18n";
import { IconCoaches, IconLog, IconProgress, IconToday, IconTrain } from "./icons";

const TABS = [
  { href: "/", key: "tabToday", icon: IconToday },
  { href: "/train", key: "tabTrain", icon: IconTrain },
  { href: "/log", key: "tabLog", icon: IconLog },
  { href: "/progress", key: "tabProgress", icon: IconProgress },
  { href: "/coaches", key: "tabCoaches", icon: IconCoaches },
] as const;

/** Exactly five tabs: Today, Train, Log, Progress, Coaches. Hidden where it would get in the way. */
export default function TabBar() {
  const path = usePathname().replace(/(.)\/$/, "$1");
  const { t } = useI18n();
  if (/^\/(login|onboarding)/.test(path) || path === "/train/workout" || path === "/coaches/chat") return null;
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  return (
    <div className="tabbar">
      <nav aria-label={t("mainNav")}>
        {TABS.map(({ href, key, icon: Icon }) => (
          <Link key={href} href={href} className="tab" aria-current={active(href) ? "page" : undefined}>
            <Icon />
            <span>{t(key)}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
