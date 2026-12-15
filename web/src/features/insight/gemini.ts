import { GoogleGenAI, type Content } from "@google/genai";

import { createClient, currentUser } from "@/features/auth/supabase-server";

import {
  LEAF_PROMPT,
  MODEL,
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  TEMPERATURE,
  parseLeafCheck,
  type LeafCheck,
} from "./request";

const DAILY_LIMIT = 20; // Docs/ai-design.md §4

const json = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Pintu bersama /api/insight dan /api/chat: wajib login, lalu potong kuota harian
 * lewat consume_quota dengan sesi pengguna (bukan service role).
 */
export async function guard({ consume = true } = {}): Promise<
  { ok: true; used: number; resetAt: string } | { ok: false; res: Response }
> {
  if (!process.env.GEMINI_API_KEY)
    return { ok: false, res: json(503, { error: "ai_disabled" }) };
  if (!(await currentUser()))
    return { ok: false, res: json(401, { error: "unauthorized" }) };
  // consume: false = hanya cek AI aktif dan sesi, mis. sebelum memuat scan tersimpan.
  if (!consume) return { ok: true, used: 0, resetAt: "" };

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

/**
 * Alirkan jawaban Gemini sebagai teks biasa. Kuota yang terpakai ikut di header untuk UI.
 * Bila Gemini gagal atau stream putus sebelum jawaban lengkap, satu kuota dikembalikan lewat refund_quota.
 */
export async function streamGemini(
  contents: Content[],
  quota: { used: number; resetAt: string },
  maxOutputTokens: number,
  /** Dipanggil sekali setelah jawaban lengkap, mis. untuk menyimpan ke chat_messages (M4). */
  onDone?: (text: string) => Promise<void>,
): Promise<Response> {
  // Klien dibuat selagi masih di dalam request: setelah Response dikirim cookies() tidak tersedia.
  const supabase = await createClient();
  const refund = async () => {
    const { error } = await supabase.rpc("refund_quota");
    if (error) console.error("refund_quota", error);
  };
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
    await refund();
    return json(502, { error: "ai_failed" });
  }

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      let streamed = false;
      try {
        for await (const chunk of stream)
          if (chunk.text) {
            full += chunk.text;
            controller.enqueue(encoder.encode(chunk.text));
          }
        streamed = true;
        if (onDone && full.trim()) await onDone(full);
        controller.close();
      } catch (e) {
        console.error("gemini stream", e);
        // Gagal di onDone (jawaban sudah lengkap terkirim) tidak dikembalikan.
        if (!streamed) await refund();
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

/**
 * Validasi "apakah ini daun?" sebelum scan disimpan (Docs/ai-design.md §1). Tidak memakai kuota harian;
 * /api/scans dibatasi rate limit sendiri. null = Gemini gagal atau jawabannya tidak sesuai skema.
 */
export async function checkLeaf(
  photoBase64: string,
): Promise<LeafCheck | null> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  try {
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: "image/jpeg", data: photoBase64 } },
            { text: LEAF_PROMPT },
          ],
        },
      ],
      config: {
        temperature: 0,
        maxOutputTokens: 200,
        responseMimeType: "application/json",
        responseJsonSchema: {
          type: "object",
          properties: {
            is_plant_leaf: { type: "boolean" },
            crop_guess: {
              type: "string",
              enum: [
                "rice",
                "corn",
                "tomato",
                "potato",
                "pepper",
                "other",
                "unknown",
              ],
            },
            quality: {
              type: "string",
              enum: ["ok", "blurry", "too_dark", "multiple_leaves"],
            },
            reason: { type: "string" },
          },
          required: ["is_plant_leaf", "crop_guess", "quality", "reason"],
        },
      },
    });
    return parseLeafCheck(res.text);
  } catch (e) {
    console.error("gemini leaf check", e);
    return null;
  }
}
