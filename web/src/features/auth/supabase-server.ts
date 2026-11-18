import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** false selama env Supabase belum diisi (mis. build CI): fitur akun disembunyikan, bukan error. */
export const authEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Klien Supabase dengan sesi pengguna dari cookie. Buat baru setiap request. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL!, SUPABASE_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Dipanggil dari Server Component: cookie disegarkan oleh src/proxy.ts.
        }
      },
    },
  });
}

/** Klaim JWT pengguna yang login (sudah diverifikasi), atau null. */
export async function currentUser() {
  if (!authEnabled) return null;
  // Tandai render ini dinamis lebih dulu: getClaims memanggil Date.now() untuk cek kedaluwarsa token,
  // yang ditolak saat prerender dengan cacheComponents.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims ?? null;
}
