import { badRequest, guard, streamGemini } from "@/features/insight/gemini";
import {
  insightPrompt,
  parseContext,
  parsePhoto,
} from "@/features/insight/request";

/** Penjelasan Gemini untuk hasil scan saat ini (foto + 3 kandidat), streaming, memakai kuota. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const ctx = parseContext(body);
  const photo = parsePhoto((body as { photo?: unknown } | null)?.photo);
  if (!ctx || !photo) return badRequest();

  const gate = await guard();
  if (!gate.ok) return gate.res;
  return streamGemini(
    [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: photo } },
          { text: insightPrompt(ctx) },
        ],
      },
    ],
    gate,
    900,
  );
}
