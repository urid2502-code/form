/**
 * Supabase Edge Function entry (Deno). Bundled by scripts/build-api.mjs into supabase/functions/api/index.js.
 * Every FORM API route is served by this one function: https://<ref>.supabase.co/functions/v1/api/<route>
 */
import { handleRequest } from "@/lib/api/router";

declare const Deno: { serve(handler: (req: Request) => Response | Promise<Response>): void };

Deno.serve((req) => handleRequest(req));
