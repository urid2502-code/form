"use client";
import Link from "next/link";
import type { Profile } from "@/lib/types";
import type { AiSettings } from "@/lib/ai-usage";
import { translator, type Locale } from "@/lib/i18n";
import { useApi } from "@/lib/client";
import ProfileForm from "@/components/ProfileForm";
import DemoBanner from "@/components/DemoBanner";
import Loading from "@/components/Loading";
import { IconBack } from "@/components/icons";

interface ProfileData { isDemo: boolean; profile: Profile; locale: Locale; ai: AiSettings; spent: number; configured: { coaching: boolean; vision: boolean } }

export default function ProfilePage() {
  const { data, error, reload } = useApi<ProfileData>("/view/profile");
  if (!data) return <Loading error={error} onRetry={reload} />;
  return (
    <main className="page">
      <Link href="/" className="back" aria-label={translator(data.locale)("tabToday")}><IconBack size={20} />{translator(data.locale)("tabToday")}</Link>
      {data.isDemo && <DemoBanner />}
      <ProfileForm
        key={`${data.isDemo}-${data.locale}`}
        initial={data.profile}
        locale={data.locale}
        ai={data.ai}
        spent={data.spent}
        configured={data.configured}
        isDemo={data.isDemo}
      />
    </main>
  );
}
