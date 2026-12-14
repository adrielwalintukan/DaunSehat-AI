import { checkLeaf } from "@/features/insight/gemini";
import { createClient, currentUser } from "@/features/auth/supabase-server";
import { parseSaveScan } from "@/features/fields/save-request";

const SCANS_PER_HOUR = 30; // Docs/ai-design.md §4

const json = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Simpan satu scan (Docs/architecture.md §5): validasi daun dengan Gemini, unggah foto ke Storage,
 * lalu tulis baris scans. Idempoten berdasarkan id dari klien, jadi antrean offline aman dikirim ulang.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return json(401, { code: "unauthorized", message: "Masuk dulu." });

  const form = await request.formData().catch(() => null);
  const scan = form && (await parseSaveScan(form));
  if (!scan)
    return json(400, {
      code: "invalid_request",
      message: "Data scan tidak valid.",
    });

  const supabase = await createClient();
  const uid = user.sub;

  // Sudah tersimpan (kirim ulang dari antrean): balas sukses tanpa memanggil Gemini lagi.
  const existing = await supabase
    .from("scans")
    .select("id")
    .eq("id", scan.id)
    .maybeSingle();
  if (existing.data) return json(200, { id: scan.id, duplicate: true });

  const rate = await supabase
    .rpc("consume_scan_rate", { p_limit: SCANS_PER_HOUR })
    .single<{ allowed: boolean; reset_at: string }>();
  if (rate.error || !rate.data)
    return json(500, {
      code: "rate_unavailable",
      message: "Coba lagi sebentar lagi.",
    });
  if (!rate.data.allowed)
    return json(429, {
      code: "rate_limited",
      message: "Terlalu banyak scan disimpan dalam satu jam.",
      resetAt: rate.data.reset_at,
    });

  // Tanpa GEMINI_API_KEY (pengembangan lokal) validasi daun dilewati; di production kunci selalu ada.
  let cropGuess: string | null = null;
  if (process.env.GEMINI_API_KEY) {
    const leaf = await checkLeaf(Buffer.from(scan.photo).toString("base64"));
    if (!leaf)
      return json(502, {
        code: "ai_failed",
        message: "Pemeriksaan foto gagal. Coba lagi.",
      });
    if (!leaf.is_plant_leaf)
      return json(422, {
        code: "not_a_leaf",
        message: leaf.reason || "Foto ini tidak tampak seperti daun tanaman.",
      });
    cropGuess = leaf.crop_guess;
  }

  // Path dibuat server dari sesi, bukan dari input klien (Docs/security-privacy.md §3).
  const path = `${uid}/${scan.id}.jpg`;
  const upload = await supabase.storage
    .from("scans")
    .upload(path, scan.photo, { contentType: "image/jpeg", upsert: true });
  if (upload.error) {
    console.error("storage upload", upload.error);
    return json(500, {
      code: "upload_failed",
      message: "Foto gagal disimpan.",
    });
  }

  const insert = await supabase.from("scans").insert({
    id: scan.id,
    field_id: scan.fieldId,
    image_path: path,
    class_key: scan.classKey,
    confidence: scan.confidence,
    unsure: scan.context.unsure,
    top3: scan.context.top3,
    model_version: scan.modelVersion,
    crop_guess: cropGuess,
    share_to_map: scan.grid !== null,
    grid_lat: scan.grid?.lat ?? null,
    grid_lng: scan.grid?.lng ?? null,
    captured_at: scan.capturedAt,
  });
  if (insert.error) {
    // 23505: permintaan kembar yang datang bersamaan; yang pertama sudah menyimpan.
    if (insert.error.code === "23505")
      return json(200, { id: scan.id, duplicate: true });
    await supabase.storage.from("scans").remove([path]);
    if (insert.error.code === "23503")
      return json(400, {
        code: "field_not_found",
        message: "Lahan tidak ditemukan.",
      });
    console.error("scans insert", insert.error);
    return json(500, { code: "save_failed", message: "Scan gagal disimpan." });
  }
  return json(201, { id: scan.id, cropGuess });
}
