import { badRequest, guard, streamGemini } from "@/features/insight/gemini";
import {
  CROP_MISMATCH_NOTE,
  PROMPT_VERSION,
  insightPrompt,
} from "@/features/insight/request";
import { isUuid } from "@/features/fields/save-request";
import {
  cropMismatch,
  loadMessages,
  loadPhotoBase64,
  loadScan,
  saveMessage,
} from "@/features/fields/saved-scan";

/**
 * Penjelasan Gemini untuk scan tersimpan; konteks dan foto diambil dari DB/Storage, jawabannya disimpan
 * sebagai pesan pertama di chat_messages. Bila penjelasan sudah ada, dikembalikan tanpa memakai kuota.
 */
export async function POST(
  _req: Request,
  ctx: RouteContext<"/api/scans/[id]/insight">,
) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return badRequest();

  const gate = await guard({ consume: false });
  if (!gate.ok) return gate.res;
  const scan = await loadScan(id);
  if (!scan) return Response.json({ error: "not_found" }, { status: 404 });

  const history = await loadMessages(id);
  if (history.length > 0)
    return new Response(history[0].text, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });

  const photo = await loadPhotoBase64(scan.imagePath);
  if (!photo) return Response.json({ error: "photo_missing" }, { status: 404 });

  const quota = await guard();
  if (!quota.ok) return quota.res;
  return streamGemini(
    [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: photo } },
          {
            text: insightPrompt(
              scan.context,
              cropMismatch(scan) ? CROP_MISMATCH_NOTE : undefined,
            ),
          },
        ],
      },
    ],
    quota,
    900,
    (text) => saveMessage(id, "model", "insight", text, PROMPT_VERSION),
  );
}
