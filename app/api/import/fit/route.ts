import { NextResponse } from "next/server";
import { db, handler, HttpError, requireSession } from "@/lib/server";
import { importFitFile } from "@/lib/sync";

export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  if (s.isDemo) throw new HttpError(400, "demo_mode");
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) throw new HttpError(400, "no_files");
  const d = await db();
  const results = [];
  for (const f of files.slice(0, 20)) {
    if (f.size > 10 * 1024 * 1024) continue;
    results.push(await importFitFile(d, s.userId, Buffer.from(await f.arrayBuffer()), f.name));
  }
  return NextResponse.json({ results });
});
