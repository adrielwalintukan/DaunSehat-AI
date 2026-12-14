import type { QueuedScan } from "./queue";

/** Kirim satu scan ke /api/scans (Docs/architecture.md §5). Dipakai panel Simpan dan sinkron antrean. */
export async function postScan(input: QueuedScan): Promise<Response> {
  const form = new FormData();
  form.set("id", input.id);
  form.set("photo", input.photo, `${input.id}.jpg`);
  form.set(
    "result",
    JSON.stringify({
      top3: input.prediction.top3,
      unsure: input.prediction.unsure,
      modelVersion: input.prediction.modelVersion,
    }),
  );
  form.set("fieldId", input.fieldId ?? "");
  form.set("capturedAt", input.capturedAt);
  form.set("shareToMap", input.grid ? "true" : "false");
  // Hanya grid yang sudah dibulatkan; koordinat asli tidak pernah ada di objek ini.
  if (input.grid) form.set("grid", JSON.stringify(input.grid));
  return fetch("/api/scans", { method: "POST", body: form });
}

/** Bentuk yang dipakai syncQueue: null bila jaringan gagal. */
export async function sendQueued(
  item: QueuedScan,
): Promise<{ status: number; message?: string } | null> {
  try {
    const res = await postScan(item);
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    return { status: res.status, message: body.message };
  } catch {
    return null;
  }
}
