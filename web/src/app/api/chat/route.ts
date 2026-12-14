import { badRequest, guard, streamGemini } from "@/features/insight/gemini";
import {
  chatContents,
  parseContext,
  parseMessages,
} from "@/features/insight/request";

/** Satu pesan chat tentang hasil scan saat ini. Riwayat dikirim klien (belum disimpan sampai M4). */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const ctx = parseContext(body);
  const messages = parseMessages(
    (body as { messages?: unknown } | null)?.messages,
  );
  if (!ctx || !messages) return badRequest();

  const gate = await guard();
  if (!gate.ok) return gate.res;
  return streamGemini(chatContents(ctx, messages), gate, 600);
}
