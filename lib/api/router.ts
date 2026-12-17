import "server-only";
import { guarded, json, MODE_HEADER } from "@/lib/server";
import { ROUTES } from "@/lib/api/routes";

/**
 * Origins allowed to call the API from a browser (comma-separated ALLOWED_ORIGINS, e.g. https://you.github.io).
 * Auth is a bearer token, never a cookie, so CORS is not what protects the data.
 */
function allowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  const list = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (list.includes("*") || list.includes(origin)) return origin;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) && process.env.NODE_ENV !== "production") return origin;
  return null;
}

function withCors(res: Response, origin: string | null): Response {
  const allowed = allowedOrigin(origin);
  if (!allowed) return res;
  const headers = new Headers(res.headers);
  headers.set("access-control-allow-origin", allowed);
  headers.set("vary", "origin");
  headers.set("access-control-expose-headers", "content-disposition");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** Path relative to the API base. Supabase passes "/api/..." (sometimes "/functions/v1/api/..."). */
export function routePath(pathname: string): string {
  const p = pathname.replace(/^\/functions\/v1(?=\/)/, "").replace(/^\/api(?=\/|$)/, "").replace(/\/+$/, "");
  return p || "/";
}

export async function handleRequest(req: Request, apiBase?: string): Promise<Response> {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    const allowed = allowedOrigin(origin);
    if (!allowed) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": allowed,
        "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
        "access-control-allow-headers": `authorization, content-type, x-form-token, ${MODE_HEADER}`,
        "access-control-max-age": "86400",
        vary: "origin",
      },
    });
  }
  const url = new URL(req.url);
  const path = routePath(url.pathname);
  const route = ROUTES[`${req.method} ${path}`];
  const base = (apiBase ?? process.env.PUBLIC_API_URL ?? `${url.origin}/api`).replace(/\/+$/, "");
  const res = route ? await guarded(() => route({ req, url, apiBase: base })) : json({ error: "not_found" }, 404);
  return withCors(res, origin);
}
