import Link from "next/link";

import { authEnabled, currentUser } from "./supabase-server";

/** Masuk, atau Riwayat + Akun bila sudah login. Tidak tampil bila Supabase belum dikonfigurasi. Keluar ada di /akun. */
export async function AuthNav() {
  if (!authEnabled) return null;
  const user = await currentUser();
  if (!user) return <Link href="/masuk">Masuk</Link>;
  return (
    <>
      <Link href="/riwayat">Riwayat</Link>
      <Link href="/akun">Akun</Link>
    </>
  );
}
