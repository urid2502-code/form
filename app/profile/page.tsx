import { redirect } from "next/navigation";
import { db, session } from "@/lib/server";
import { getProfile, getUser } from "@/lib/store";
import { getAiSettings, monthSpend } from "@/lib/ai-usage";
import { aiConfig } from "@/lib/agents/provider";
import { visionProvider } from "@/lib/food/vision";
import ProfileForm from "@/components/ProfileForm";
import DemoBanner from "@/components/DemoBanner";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const s = await session();
  if (!s) redirect("/login");
  const d = await db();
  const [{ profile }, user, ai, spent] = await Promise.all([getProfile(d, s.userId), getUser(d, s.userId), getAiSettings(d, s.userId), monthSpend(d, s.userId)]);
  return (
    <main className="page stack">
      {s.isDemo && <DemoBanner />}
      <ProfileForm
        initial={profile}
        locale={user?.locale === "en" ? "en" : "he"}
        ai={ai}
        spent={Math.round(spent * 100) / 100}
        configured={{ coaching: Boolean(aiConfig()), vision: Boolean(visionProvider()) }}
        isDemo={s.isDemo}
      />
    </main>
  );
}
