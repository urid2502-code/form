/**
 * Local API server for development: the same router as the Edge Function, on Node, with PGlite (or DATABASE_URL).
 * Run: npm run api   (http://localhost:8787). The web app (npm run dev) calls it by default.
 * Settings come from the shell environment; .env.local holds the production settings used by npm run deploy:function.
 */
import { createServer } from "node:http";
import { handleRequest } from "../lib/api/router";

const port = Number(process.env.API_PORT ?? 8787);

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = chunks.length && req.method !== "GET" && req.method !== "HEAD" ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const out = await handleRequest(new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers, body }), `http://localhost:${port}`);
  res.writeHead(out.status, Object.fromEntries(out.headers.entries()));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(port, () => console.log(`FORM API on http://localhost:${port}`));
