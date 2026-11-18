import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/features/auth/supabase-server";

/** Tujuan tautan email: tukar kode (PKCE) atau token_hash menjadi sesi, lalu kembali ke aplikasi. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = params.get("next") ?? "/scan";
  // Hanya path di situs ini, supaya tautan tidak bisa dipakai untuk mengalihkan ke situs lain.
  const safeNext =
    next.startsWith("/") && !next.startsWith("//") ? next : "/scan";

  const supabase = await createClient();
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
      : { error: new Error("tautan tidak lengkap") };

  const target = request.nextUrl.clone();
  target.search = "";
  target.pathname = error ? "/masuk" : safeNext;
  if (error) target.searchParams.set("gagal", "1");
  return NextResponse.redirect(target);
}
