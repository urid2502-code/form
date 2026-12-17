import "server-only";
import type { Db } from "@/lib/db";
import { garminApiKey } from "@/lib/connections";

/**
 * Garmin Connect Personal API (official, read-only, one person's own data).
 * Endpoints and the token flow follow Garmin's own client, github.com/garmin/connect-personal-api-python.
 * The key is created at connect.garmin.com/app/settings/personalApiToken and lives only in an env var.
 */
export const GARMIN_BASE = process.env.GARMIN_PERSONAL_API_BASE_URL ?? "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";

export class GarminError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

function jwtExpiry(token: string): number {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    if (typeof payload.exp === "number") return payload.exp * 1000;
  } catch {
    /* fall through */
  }
  return Date.now() + 12 * 3600 * 1000;
}

export class GarminClient {
  constructor(private db: Db, private userId: string, private apiKey: string, private fetchImpl: typeof fetch = fetch) {}

  /** The key from the GARMIN_PERSONAL_API_KEY env var, or the one the athlete saved on the Integrations screen. */
  static async forUser(db: Db, userId: string): Promise<GarminClient | null> {
    const key = await garminApiKey(db, userId);
    return key ? new GarminClient(db, userId, key) : null;
  }

  private async token(force = false): Promise<string> {
    if (!force) {
      const rows = await this.db.query<{ value: { token: string; exp: number } }>(
        "select value from kv where user_id = $1 and key = 'garmin_token'",
        [this.userId],
      );
      const cached = rows[0]?.value;
      // Refresh an hour early, as Garmin's client does.
      if (cached && cached.exp - Date.now() > 3600_000) return cached.token;
    }
    const res = await this.fetchImpl(GARMIN_BASE + TOKEN_PATH, {
      method: "POST",
      headers: { Accept: "*/*", Authorization: `ApiKey ${this.apiKey}` },
    });
    if (!res.ok) throw new GarminError(`Garmin token request failed (${res.status}). Check that the personal API key is valid and not expired.`, res.status);
    const token = (await res.text()).trim(); // returned as plain text, not JSON
    const exp = jwtExpiry(token);
    await this.db.query(
      `insert into kv (user_id, key, value, expires_at) values ($1, 'garmin_token', $2::text::jsonb, to_timestamp($3 / 1000.0))
       on conflict (user_id, key) do update set value = excluded.value, expires_at = excluded.expires_at`,
      [this.userId, JSON.stringify({ token, exp }), exp],
    );
    return token;
  }

  async get(path: string, params?: Record<string, string | number>): Promise<unknown> {
    const url = new URL(GARMIN_BASE + path);
    for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, String(v));
    let res = await this.fetchImpl(url, { headers: { Accept: "application/json", Authorization: `Bearer ${await this.token()}` } });
    if (res.status === 401) {
      res = await this.fetchImpl(url, { headers: { Accept: "application/json", Authorization: `Bearer ${await this.token(true)}` } });
    }
    if (res.status === 204 || res.status === 404) return null;
    if (!res.ok) throw new GarminError(`Garmin ${path} returned ${res.status}`, res.status);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  dailySummaries = (start: string, end: string) => this.get("/usersummary-service/v2/dailysummaries", { startDate: start, endDate: end });
  dailySleep = (date: string) => this.get("/sleep-service/sleep/dailySleep", { date });
  sleepSummaries = (start: string, end: string) => this.get("/sleep-service/sleep/dailySleepSummariesByDate", { startDate: start, endDate: end });
  hrvSummaries = (start: string, end: string) => this.get(`/hrv-service/hrv/daily/${start}/${end}`);
  weight = (start: string, end: string) => this.get(`/weight-service/weight/range/${start}/${end}`);
  vo2max = (start: string, end: string) => this.get(`/metrics-service/metrics/maxmet/daily/${start}/${end}`);
  hydration = (start: string, end: string) => this.get(`/usersummary-service/stats/hydration/daily/${start}/${end}`);
  foodLog = (date: string) => this.get(`/nutrition-service/food/logs/${date}`);
  heartRateZones = () => this.get("/biometric-service/heartRateZones/v2");
  activities = (start: string, end: string, limit = 100) =>
    this.get("/activitylist-service/activities/search/activities", { start: 0, limit, startDate: start, endDate: end });
}
