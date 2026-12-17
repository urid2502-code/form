import { audit } from "@/lib/db";
import { db, handler, requireSession } from "@/lib/server";
import { exportAllData } from "@/lib/store";

export const GET = handler(async () => {
  const s = await requireSession();
  const d = await db();
  const data = await exportAllData(d, s.userId);
  await audit(d, s.userId, "data.export");
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="form-export-${new Date().toISOString().slice(0, 10)}.json"` },
  });
});
