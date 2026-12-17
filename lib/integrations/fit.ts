import "server-only";
import type { Activity } from "@/lib/types";
import { localDate } from "@/lib/dates";
import { sportFromType } from "@/lib/integrations/garmin/mapper";

/** Manual .FIT import: a fallback for activities when the Garmin API key is not set up. */
export async function parseFit(buf: Buffer, tz: string, fileName: string): Promise<Activity[]> {
  const mod = (await import("fit-file-parser")) as unknown as { default: new (o: object) => { parse: (b: Buffer, cb: (e: unknown, d: FitData) => void) => void } };
  const FitParser = mod.default;
  const parser = new FitParser({ force: true, speedUnit: "m/s", lengthUnit: "m", elapsedRecordField: false, mode: "list" });
  const data: FitData = await new Promise((resolve, reject) => parser.parse(buf, (err, d) => (err ? reject(err) : resolve(d))));
  const sessions = data.sessions ?? [];
  return sessions.map((s, i) => {
    const start = new Date(s.start_time);
    return {
      source: "fit_file",
      externalId: `${fileName}:${start.toISOString()}:${i}`,
      sport: sportFromType(`${s.sport ?? ""} ${s.sub_sport ?? ""}`),
      name: s.sport ?? "activity",
      startTime: start.toISOString(),
      localDate: localDate(start, tz),
      durationS: s.total_timer_time ?? s.total_elapsed_time ?? 0,
      distanceM: s.total_distance ?? null,
      avgHr: s.avg_heart_rate ?? null,
      maxHr: s.max_heart_rate ?? null,
      calories: s.total_calories ?? null,
      elevationGainM: s.total_ascent ?? null,
      avgCadence: s.avg_cadence ? s.avg_cadence * (s.sport === "running" ? 2 : 1) : null,
    } satisfies Activity;
  });
}

interface FitData {
  sessions?: {
    start_time: string | Date;
    sport?: string;
    sub_sport?: string;
    total_timer_time?: number;
    total_elapsed_time?: number;
    total_distance?: number;
    avg_heart_rate?: number;
    max_heart_rate?: number;
    total_calories?: number;
    total_ascent?: number;
    avg_cadence?: number;
  }[];
}
