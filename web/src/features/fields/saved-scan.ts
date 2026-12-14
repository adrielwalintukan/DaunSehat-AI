import { createClient } from "@/features/auth/supabase-server";
import type { ChatMessage, ScanContext } from "@/features/insight/request";

import { CATALOG, type Crop } from "../scan/catalog";

export type SavedScan = {
  id: string;
  imagePath: string;
  context: ScanContext;
  cropGuess: string | null;
};

/** Scan tersimpan milik pengguna yang login (RLS), atau null. Konteks AI diambil dari DB, bukan dari klien. */
export async function loadScan(id: string): Promise<SavedScan | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("scans")
    .select("id, image_path, top3, unsure, crop_guess")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    imagePath: data.image_path,
    context: { top3: data.top3, unsure: data.unsure },
    cropGuess: data.crop_guess,
  };
}

export async function loadPhotoBase64(path: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.storage.from("scans").download(path);
  return data ? Buffer.from(await data.arrayBuffer()).toString("base64") : null;
}

export async function loadMessages(scanId: string): Promise<ChatMessage[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("chat_messages")
    .select("role, content")
    .eq("scan_id", scanId)
    .order("id", { ascending: true });
  return (data ?? []).map((m) => ({ role: m.role, text: m.content }));
}

export async function saveMessage(
  scanId: string,
  role: "user" | "model",
  kind: "insight" | "chat",
  content: string,
  promptVersion?: string,
) {
  const supabase = await createClient();
  const { error } = await supabase.from("chat_messages").insert({
    scan_id: scanId,
    role,
    kind,
    content: content.slice(0, 8000),
    prompt_version: promptVersion ?? null,
  });
  if (error) console.error("chat_messages insert", error);
}

/** true bila Gemini menebak tanaman lain dari yang diprediksi model (Docs/ai-design.md §1). */
export function cropMismatch(scan: SavedScan): boolean {
  const crop: Crop = CATALOG[scan.context.top3[0].classId].crop;
  return (
    scan.cropGuess !== null &&
    scan.cropGuess !== "unknown" &&
    scan.cropGuess !== crop
  );
}
