"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { authEnabled, createClient } from "./supabase-server";

export type LinkState = { status: "idle" | "sent" | "error"; message?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Kirim tautan masuk (magic link). Akun baru dibuat otomatis pada pemakaian pertama. */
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

export async function signOut() {
  if (authEnabled) await (await createClient()).auth.signOut();
  redirect("/");
}
