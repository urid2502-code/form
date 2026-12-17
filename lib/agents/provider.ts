import "server-only";
import { z } from "zod";

/**
 * Configurable AI provider for text and structured output. Today: Anthropic Messages API,
 * called from the server only (keys never reach the browser).
 * Structured output is forced with a single tool whose input schema is the Zod schema,
 * then validated again with Zod before anything is used.
 */
export interface AiConfig {
  apiKey: string;
  specialistModel: string;
  headModel: string;
  visionModel: string;
  timeoutMs: number;
}

export function aiConfig(): AiConfig | null {
  if ((process.env.AI_PROVIDER ?? "anthropic") !== "anthropic") return null;
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    specialistModel: process.env.FORM_MODEL_SPECIALIST ?? "claude-haiku-5-5",
    headModel: process.env.FORM_MODEL_HEAD ?? "claude-sonnet-5-5",
    visionModel: process.env.FORM_MODEL_VISION ?? "claude-sonnet-5-5",
    timeoutMs: Number(process.env.FORM_AI_TIMEOUT_MS ?? 45000),
  };
}

export class AiError extends Error {}

export interface Usage {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } };

export async function structuredCall<S extends z.ZodTypeAny>(opts: {
  cfg: AiConfig;
  model: string;
  system: string;
  user: string | ContentBlock[];
  schema: S;
  toolName: string;
  maxTokens?: number;
  fetchImpl?: typeof fetch;
  onUsage?: (u: Usage) => void | Promise<void>;
}): Promise<z.infer<S>> {
  const { cfg, model, system, user, schema, toolName } = opts;
  const inputSchema = z.toJSONSchema(schema, { target: "draft-7", io: "input" }) as Record<string, unknown>;
  delete inputSchema.$schema;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);
  try {
    const res = await (opts.fetchImpl ?? fetch)("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: opts.maxTokens ?? 2500,
        system,
        messages: [{ role: "user", content: user }],
        tools: [{ name: toolName, description: "Submit your structured answer.", input_schema: inputSchema }],
        tool_choice: { type: "tool", name: toolName },
      }),
    });
    if (!res.ok) throw new AiError(`AI request failed (${res.status})`);
    const data = (await res.json()) as { content?: { type: string; name?: string; input?: unknown }[]; usage?: { input_tokens?: number; output_tokens?: number } };
    if (opts.onUsage && data.usage) {
      await opts.onUsage({ provider: "anthropic", model, inputTokens: data.usage.input_tokens ?? 0, outputTokens: data.usage.output_tokens ?? 0 });
    }
    const block = data.content?.find((c) => c.type === "tool_use" && c.name === toolName);
    if (!block) throw new AiError("AI returned no structured answer");
    const parsed = schema.safeParse(block.input);
    if (!parsed.success) throw new AiError("AI answer failed schema validation: " + parsed.error.issues.slice(0, 3).map((i) => i.path.join(".") + " " + i.message).join("; "));
    return parsed.data;
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError(e instanceof Error && e.name === "AbortError" ? "AI request timed out" : "AI request failed");
  } finally {
    clearTimeout(timer);
  }
}
