"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useI18n } from "./I18n";
import { IconDevices, IconNutrition, IconPlus, IconProfile, IconToday } from "./icons";
import FoodLogger from "./FoodLogger";

export default function TabBar() {
  const path = usePathname().replace(/(.)\/$/, "$1");
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const tab = (href: string, label: string, icon: React.ReactNode) => (
    <Link href={href} className="tab" aria-current={path === href ? "page" : undefined}>
      {icon}
      <span>{label}</span>
    </Link>
  );
  if (path === "/login") return null;
  return (
    <>
      <div className="tabbar">
        <nav aria-label="Main">
          {tab("/", t("tabToday"), <IconToday />)}
          {tab("/nutrition", t("tabNutrition"), <IconNutrition />)}
          <button className="fab" onClick={() => setOpen(true)} aria-label={t("logFood")}>
            <IconPlus size={26} />
          </button>
          {tab("/devices", t("tabDevices"), <IconDevices />)}
          {tab("/profile", t("tabProfile"), <IconProfile />)}
        </nav>
      </div>
      {open && <FoodLogger onClose={() => setOpen(false)} />}
    </>
  );
}
