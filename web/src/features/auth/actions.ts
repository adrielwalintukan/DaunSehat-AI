"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { authEnabled, createClient } from "./supabase-server";

export type LinkState = { status: "idle" | "sent" | "error"; message?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Kirim email berisi kode 6 digit dan tautan masuk. Akun baru dibuat otomatis pada pemakaian pertama. */
export async function sendMagicLink(
  _prev: LinkState,
  form: FormData,
): Promise<LinkState> {
  if (!authEnabled)
    return { status: "error", message: "Fitur akun belum disiapkan." };
  const email = String(form.get("email") ?? "").trim();
  if (email.length > 254 || !EMAIL.test(email))
    return { status: "error", message: "Alamat email tidak valid." };

  // Supabase hanya menerima tujuan yang terdaftar di Redirect URLs, jadi origin palsu ditolak di sana.
  const origin = (await headers()).get("origin");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/confirm?next=/scan` },
  });
  if (error)
    return {
      status: "error",
      message:
        error.status === 429
          ? "Terlalu banyak permintaan. Tunggu beberapa menit lalu coba lagi."
          : "Tautan gagal dikirim. Coba lagi sebentar lagi.",
    };
  return { status: "sent", message: email };
}

const CODE = /^\d{6,10}$/;

/** Tukar kode dari email menjadi sesi di tab ini, jadi tidak bergantung pada browser yang membuka email. */
export async function verifyCode(
  _prev: LinkState,
  form: FormData,
): Promise<LinkState> {
  if (!authEnabled)
    return { status: "error", message: "Fitur akun belum disiapkan." };
  const email = String(form.get("email") ?? "").trim();
  const token = String(form.get("code") ?? "").replace(/\s/g, "");
  if (email.length > 254 || !EMAIL.test(email) || !CODE.test(token))
    return { status: "error", message: "Masukkan kode angka dari email." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });
  if (error)
    return {
      status: "error",
      message:
        error.status === 429
          ? "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi."
          : "Kode salah atau sudah kedaluwarsa. Minta kode baru bila perlu.",
    };
  redirect("/scan");
}

/** Arahkan ke halaman izin Google; Supabase mengembalikan ke /auth/confirm dengan kode PKCE. */
export async function signInWithGoogle() {
  if (!authEnabled) redirect("/masuk");
  const origin = (await headers()).get("origin");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/confirm?next=/scan` },
  });
  redirect(error || !data.url ? "/masuk?gagal=1" : data.url);
}

export async function signOut() {
  if (authEnabled) await (await createClient()).auth.signOut();
  redirect("/");
}
