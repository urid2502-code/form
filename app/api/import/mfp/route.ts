import { NextResponse } from "next/server";
import { db, handler, HttpError, requireSession } from "@/lib/server";
import { importMyFitnessPal } from "@/lib/sync";

/** MyFitnessPal Premium export: upload "Nutrition Summary" and/or "Progress" CSV files. */
export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  if (s.isDemo) throw new HttpError(400, "demo_mode");
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) throw new HttpError(400, "no_files");
  const d = await db();
  const results = [];
  for (const f of files.slice(0, 5)) {
    if (f.size > 20 * 1024 * 1024) { results.push({ provider: "myfitnesspal", status: "error", records: 0, message: `${f.name}: too large` }); continue; }
    results.push(await importMyFitnessPal(d, s.userId, await f.text(), f.name));
  }
  return NextResponse.json({ results });
});
