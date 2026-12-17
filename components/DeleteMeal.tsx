"use client";
import { api, refresh } from "@/lib/client";

export default function DeleteMeal({ mealId, label }: { mealId: string; label: string }) {
  return (
    <button className="linkbtn xs" style={{ color: "var(--bad)" }} onClick={async () => {
      await api(`/food/log?mealId=${mealId}`, { method: "DELETE" });
      refresh();
    }}>{label}</button>
  );
}
