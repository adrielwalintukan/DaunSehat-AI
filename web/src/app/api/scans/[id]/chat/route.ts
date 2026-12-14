import { badRequest, guard, streamGemini } from "@/features/insight/gemini";
import {
  PROMPT_VERSION,
  chatContents,
  parseMessages,
} from "@/features/insight/request";
import { isUuid } from "@/features/fields/save-request";
import {
  loadMessages,
  loadScan,
  saveMessage,
} from "@/features/fields/saved-scan";

/**
 * Satu pesan chat untuk scan tersimpan. Klien hanya mengirim teks pertanyaan; riwayat dibaca dari
 * chat_messages (bukan dari klien), sehingga riwayat tidak bisa disisipi (Docs/security-privacy.md §3).
 */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/scans/[id]/chat">,
) {
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as {
    text?: unknown;
  } | null;
  if (!isUuid(id) || !body) return badRequest();

  const gate = await guard({ consume: false });
  if (!gate.ok) return gate.res;
  const scan = await loadScan(id);
  if (!scan) return Response.json({ error: "not_found" }, { status: 404 });

  const question = { role: "user" as const, text: body.text };
  const history = (await loadMessages(id)).slice(-19);
  const messages = parseMessages([...history, question]);
  if (!messages) return badRequest();

  const quota = await guard();
  if (!quota.ok) return quota.res;
  // Pertanyaan dan jawaban disimpan bersama setelah jawaban lengkap, jadi kegagalan Gemini tidak
  // meninggalkan pertanyaan tanpa jawaban di riwayat.
  return streamGemini(
    chatContents(scan.context, messages),
    quota,
    600,
    async (text) => {
      await saveMessage(id, "user", "chat", messages.at(-1)!.text);
      await saveMessage(id, "model", "chat", text, PROMPT_VERSION);
    },
  );
}
