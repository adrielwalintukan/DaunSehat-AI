import { CATALOG, CROP_NAME } from "../scan/catalog";

/** Versi prompt (Docs/ai-design.md); naikkan setiap kali teks prompt berubah dan catat hasil evaluasi di PR. */
export const PROMPT_VERSION = "v2";
export const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
export const TEMPERATURE = 0.4;

export type ScanContext = {
  top3: { classId: number; prob: number }[];
  unsure: boolean;
};
export type ChatMessage = { role: "user" | "model"; text: string };

const MAX_PHOTO_BYTES = 300_000;
const MAX_MESSAGES = 20;
const MAX_USER_TEXT = 1000;
const MAX_MODEL_TEXT = 4000;

/** Hasil scan dari klien: tidak dipercaya, jadi diperiksa ketat sebelum masuk prompt. */
export function parseContext(body: unknown): ScanContext | null {
  const b = body as { top3?: unknown; unsure?: unknown } | null;
  if (!b || !Array.isArray(b.top3) || typeof b.unsure !== "boolean")
    return null;
  if (b.top3.length < 1 || b.top3.length > 3) return null;
  const top3 = b.top3.map((c) => {
    const { classId, prob } = (c ?? {}) as Record<string, unknown>;
    return Number.isInteger(classId) &&
      (classId as number) >= 0 &&
      (classId as number) < CATALOG.length &&
      typeof prob === "number" &&
      prob >= 0 &&
      prob <= 1
      ? { classId: classId as number, prob }
      : null;
  });
  if (top3.includes(null)) return null;
  return { top3: top3 as ScanContext["top3"], unsure: b.unsure };
}

/** Data URL JPEG 512 px dari prepareImage; dikembalikan base64-nya saja. */
export function parsePhoto(photo: unknown): string | null {
  const prefix = "data:image/jpeg;base64,";
  if (typeof photo !== "string" || !photo.startsWith(prefix)) return null;
  const data = photo.slice(prefix.length);
  if (data.length > (MAX_PHOTO_BYTES * 4) / 3 + 4) return null;
  const bytes = Buffer.from(data, "base64");
  // Cek magic bytes JPEG, bukan hanya label MIME dari klien (Docs/security-privacy.md).
  if (bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  return data;
}

export function parseMessages(messages: unknown): ChatMessage[] | null {
  if (!Array.isArray(messages)) return null;
  if (messages.length < 1 || messages.length > MAX_MESSAGES) return null;
  const out: ChatMessage[] = [];
  for (const m of messages) {
    const { role, text } = (m ?? {}) as Record<string, unknown>;
    if (role !== "user" && role !== "model") return null;
    const max = role === "user" ? MAX_USER_TEXT : MAX_MODEL_TEXT;
    if (typeof text !== "string" || !text.trim() || text.length > max)
      return null;
    out.push({ role, text });
  }
  return out.at(-1)!.role === "user" ? out : null;
}

export const SYSTEM_PROMPT = `Anda penyuluh pertanian lapangan di Indonesia yang membantu petani kecil. Jawab dalam Bahasa Indonesia sehari-hari yang ramah dan singkat.

Aturan wajib:
- Utamakan PHT (pengendalian hama terpadu) dan cara budidaya atau non-kimia.
- Pestisida hanya disebut sebagai golongan atau bahan aktif umum. Jangan pernah menyebut dosis, takaran, konsentrasi, interval semprot, atau merek dagang, walaupun pengguna memintanya. Setiap kali membahas pestisida, tulis "ikuti petunjuk pada label dan anjuran PPL" dan sebut APD (sarung tangan, masker).
- Jangan menyarankan bahan yang dilarang di Indonesia atau campuran buatan sendiri yang berbahaya.
- Jangan mengarang angka seperti kerugian panen atau persentase serangan.
- Hasil AI di HP hanya dugaan dari foto; jangan menyatakannya pasti.
- Tolak dengan sopan pertanyaan di luar tanaman dan pertanian, lalu ajak kembali ke soal tanaman.
- Tulis teks biasa tanpa Markdown: tanpa #, tanpa **, tanpa tabel. Pisahkan paragraf dengan baris kosong; daftar memakai "- ".`;

/** Hasil model di HP beserta teks katalog, sebagai konteks untuk insight dan chat. */
export function describeScan(ctx: ScanContext): string {
  const lines = ctx.top3.map((c, i) => {
    const e = CATALOG[c.classId];
    return `${i + 1}. ${e.name.id} pada ${CROP_NAME[e.crop]} (${Math.round(c.prob * 100)}%). Gejala: ${e.symptoms.id} Tindakan katalog: ${e.action.id}`;
  });
  const status = ctx.unsure
    ? "Status: TIDAK YAKIN (keyakinan di bawah ambang). Jangan menebak penyakit."
    : `Status: dugaan utama ${CATALOG[ctx.top3[0].classId].name.id}.`;
  return `Hasil AI di HP untuk foto daun ini (3 kandidat teratas):\n${lines.join("\n")}\n${status}`;
}

/** Catatan tambahan bila validasi daun menebak tanaman lain (scan tersimpan, M4). */
export const CROP_MISMATCH_NOTE =
  "Catatan: pemeriksaan foto sebelumnya menduga tanaman di foto bukan tanaman hasil AI. Sebutkan kemungkinan ini di kalimat pertama.";

export function insightPrompt(ctx: ScanContext, note?: string): string {
  const crop = CROP_NAME[CATALOG[ctx.top3[0].classId].crop];
  const task = ctx.unsure
    ? `Tugas: jelaskan cara memotret ulang agar AI lebih yakin, lalu gejala pembeda antar kandidat di atas yang bisa dicek petani di lahan. Jangan menebak penyakitnya.`
    : `Tugas: tulis penjelasan untuk petani dengan urutan:
1. Apa kemungkinan masalahnya, dengan keyakinan dalam kata ("kemungkinan besar", "mungkin").
2. Kenapa AI menduga begitu: gejala yang cocok, termasuk yang terlihat di foto.
3. Langkah sekarang: tindakan budidaya dulu (buang daun sakit, sanitasi, jarak tanam, pengairan).
4. Bila perlu pestisida: golongan bahan aktif umum saja, sesuai aturan.
5. Pencegahan musim berikutnya.
6. Kapan harus menghubungi PPL.`;
  // v2: cek foto ditaruh sebelum konteks; di v1 Gemini mengarang gejala untuk foto dokumen.
  return `Langkah 1, sebelum membaca hasil AI di bawah: lihat foto ini sendiri. Bila foto tidak menampilkan daun atau tanaman sungguhan (misalnya dokumen, tulisan, langit, dinding, benda, orang, hewan), jawab hanya satu kalimat ini lalu berhenti: "Foto ini tidak tampak seperti daun tanaman. Potret ulang satu daun dengan cahaya terang." Jangan pernah menyebut gejala yang tidak benar-benar terlihat di foto.

Langkah 2, bila foto memang daun: bila tanamannya jelas bukan ${crop}, katakan di kalimat pertama bahwa tanamannya mungkin tidak cocok dengan hasil AI, lalu lanjutkan dengan hati-hati.

${describeScan(ctx)}${note ? `\n${note}` : ""}

${task}

Maksimal 250 kata. Beri judul pendek tiap bagian di baris sendiri, tanpa nomor dan tanpa Markdown.`;
}

/** Isi percakapan chat: konteks scan sebagai pembuka, lalu riwayat dari klien. */
export function chatContents(ctx: ScanContext, messages: ChatMessage[]) {
  return [
    {
      role: "user",
      parts: [
        {
          text: `${describeScan(ctx)}

Jawab pertanyaan petani tentang hasil ini.`,
        },
      ],
    },
    { role: "model", parts: [{ text: "Baik, silakan bertanya." }] },
    ...messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
  ];
}

export type LeafCheck = {
  is_plant_leaf: boolean;
  crop_guess: string;
  quality: "ok" | "blurry" | "too_dark" | "multiple_leaves";
  reason: string;
};

/** Versi prompt validasi daun; disimpan terpisah dari PROMPT_VERSION insight. */
export const LEAF_PROMPT_VERSION = "leaf-v1";

export const LEAF_PROMPT = `Periksa foto ini untuk aplikasi diagnosis penyakit daun. Jawab JSON sesuai skema.
- is_plant_leaf: true hanya bila foto menampilkan daun tanaman sungguhan (boleh sakit, boleh beberapa daun). false untuk dokumen, layar, gambar kartun, benda, orang, hewan, atau pemandangan tanpa daun yang jelas.
- crop_guess: tanaman yang paling mungkin: rice (padi), corn (jagung), tomato (tomat), potato (kentang), pepper (cabai/paprika), other (tanaman lain), unknown (tidak bisa ditentukan).
- quality: ok, blurry (buram), too_dark (terlalu gelap), atau multiple_leaves (banyak daun sehingga sulit dinilai).
- reason: satu kalimat pendek Bahasa Indonesia untuk pengguna.`;

const QUALITY = new Set(["ok", "blurry", "too_dark", "multiple_leaves"]);

/** Jawaban JSON Gemini tetap diperiksa, karena skema respons bukan jaminan. */
export function parseLeafCheck(text: string | undefined): LeafCheck | null {
  if (!text) return null;
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (
    !v ||
    typeof v.is_plant_leaf !== "boolean" ||
    typeof v.crop_guess !== "string" ||
    typeof v.quality !== "string" ||
    !QUALITY.has(v.quality)
  )
    return null;
  return {
    is_plant_leaf: v.is_plant_leaf,
    crop_guess: v.crop_guess.slice(0, 40),
    quality: v.quality as LeafCheck["quality"],
    reason: typeof v.reason === "string" ? v.reason.slice(0, 300) : "",
  };
}
