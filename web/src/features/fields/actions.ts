"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient, currentUser } from "@/features/auth/supabase-server";

import { CROP_NAME } from "../scan/catalog";
import { isUuid } from "./save-request";

export type FormState = { error?: string; ok?: boolean };

async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/masuk");
  return user;
}

function fieldInput(form: FormData): { name: string; crop: string } | string {
  const name = String(form.get("name") ?? "").trim();
  const crop = String(form.get("crop") ?? "");
  if (name.length < 1 || name.length > 60)
    return "Nama lahan 1 sampai 60 karakter.";
  if (!(crop in CROP_NAME)) return "Pilih tanaman.";
  return { name, crop };
}

export async function createField(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  await requireUser();
  const input = fieldInput(form);
  if (typeof input === "string") return { error: input };
  const supabase = await createClient();
  const { error } = await supabase.from("fields").insert(input);
  if (error) return { error: "Lahan gagal dibuat. Coba lagi." };
  revalidatePath("/lahan");
  return { ok: true };
}

export async function renameField(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  await requireUser();
  const id = form.get("id");
  const input = fieldInput(form);
  if (!isUuid(id)) return { error: "Lahan tidak ditemukan." };
  if (typeof input === "string") return { error: input };
  const supabase = await createClient();
  const { error } = await supabase.from("fields").update(input).eq("id", id);
  if (error) return { error: "Lahan gagal diubah. Coba lagi." };
  revalidatePath("/lahan");
  return { ok: true };
}

/** Hapus lahan: scan-nya tetap ada tanpa lahan (field_id null), Docs/security-privacy.md §4. */
export async function deleteField(form: FormData) {
  await requireUser();
  const id = form.get("id");
  if (!isUuid(id)) return;
  const supabase = await createClient();
  await supabase.from("fields").delete().eq("id", id);
  revalidatePath("/lahan");
  revalidatePath("/riwayat");
}

/** Pindahkan scan ke lahan lain (atau tanpa lahan). Hanya field_id yang boleh diubah (RLS + grant kolom). */
export async function moveScan(form: FormData) {
  await requireUser();
  const id = form.get("id");
  const fieldRaw = form.get("fieldId");
  const fieldId = fieldRaw ? String(fieldRaw) : null;
  if (!isUuid(id) || (fieldId !== null && !isUuid(fieldId))) return;
  const supabase = await createClient();
  await supabase.from("scans").update({ field_id: fieldId }).eq("id", id);
  revalidatePath(`/riwayat/${id}`);
  revalidatePath("/riwayat");
}

/** Hapus satu scan: file Storage dulu, lalu baris (chat ikut terhapus lewat cascade). */
export async function deleteScan(form: FormData) {
  await requireUser();
  const id = form.get("id");
  if (!isUuid(id)) return;
  const supabase = await createClient();
  const { data } = await supabase
    .from("scans")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  if (data) {
    await supabase.storage.from("scans").remove([data.image_path]);
    await supabase.from("scans").delete().eq("id", id);
  }
  revalidatePath("/riwayat");
  redirect("/riwayat");
}
