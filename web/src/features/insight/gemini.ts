import { GoogleGenAI, type Content } from "@google/genai";

import { createClient, currentUser } from "@/features/auth/supabase-server";

import { MODEL, PROMPT_VERSION, SYSTEM_PROMPT, TEMPERATURE } from "./request";

const DAILY_LIMIT = 20; // Docs/ai-design.md §4

const json = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Pintu bersama /api/insight dan /api/chat: wajib login, lalu potong kuota harian
 * lewat consume_quota dengan sesi pengguna (bukan service role).
 */
export async function guard(): Promise<
  { ok: true; used: number; resetAt: string } | { ok: false; res: Response }
> {
  if (!process.env.GEMINI_API_KEY)
    return { ok: false, res: json(503, { error: "ai_disabled" }) };
  if (!(await currentUser()))
    return { ok: false, res: json(401, { error: "unauthorized" }) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("consume_quota", { p_limit: DAILY_LIMIT })
    .single<{ allowed: boolean; used: number; reset_at: string }>();
  if (error || !data)
    return { ok: false, res: json(500, { error: "quota_unavailable" }) };
  if (!data.allowed)
    return {
      ok: false,
      res: json(429, { error: "quota_exceeded", resetAt: data.reset_at }),
    };
  return { ok: true, used: data.used, resetAt: data.reset_at };
}

export const badRequest = () => json(400, { error: "invalid_request" });

/** Alirkan jawaban Gemini sebagai teks biasa. Kuota yang terpakai ikut di header untuk UI. */
export async function streamGemini(
  contents: Content[],
  quota: { used: number; resetAt: string },
  maxOutputTokens: number,
): Promise<Response> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  let stream;
  try {
    stream = await ai.models.generateContentStream({
      model: MODEL,
      contents,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        maxOutputTokens,
        temperature: TEMPERATURE,
      },
    });
  } catch (e) {
    console.error("gemini", e);
    return json(502, { error: "ai_failed" });
  }

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of stream)
          if (chunk.text) controller.enqueue(encoder.encode(chunk.text));
        controller.close();
      } catch (e) {
        console.error("gemini stream", e);
        controller.error(e);
      }
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Quota-Used": String(quota.used),
      "X-Quota-Limit": String(DAILY_LIMIT),
      "X-Quota-Reset": quota.resetAt,
      "X-Prompt-Version": PROMPT_VERSION,
    },
  });
}
