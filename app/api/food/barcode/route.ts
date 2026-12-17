import { NextResponse } from "next/server";
import { db, handler, HttpError, rateLimit, requireSession } from "@/lib/server";
import { lookupBarcode } from "@/lib/food/service";

export const GET = handler(async (req: Request) => {
  const s = await requireSession();
  rateLimit("barcode:" + s.userId, 60, 60_000);
  const code = new URL(req.url).searchParams.get("code") ?? "";
  if (!/^\d{6,14}$/.test(code)) throw new HttpError(400, "bad_barcode");
  return NextResponse.json(await lookupBarcode(await db(), s.userId, code));
});
