"use client";
import { useRouter } from "next/navigation";

export default function DeleteMeal({ mealId, label }: { mealId: string; label: string }) {
  const router = useRouter();
  return (
    <button className="linkbtn xs" style={{ color: "var(--bad)" }} onClick={async () => {
      await fetch(`/api/food/log?mealId=${mealId}`, { method: "DELETE" });
      router.refresh();
    }}>{label}</button>
  );
}
