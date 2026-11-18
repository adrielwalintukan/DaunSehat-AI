import Link from "next/link";

import { signOut } from "./actions";
import { authEnabled, currentUser } from "./supabase-server";

/** Masuk/Keluar di header. Tidak tampil bila Supabase belum dikonfigurasi. */
export async function AuthNav() {
  if (!authEnabled) return null;
  const user = await currentUser();
  if (!user) return <Link href="/masuk">Masuk</Link>;
  return (
    <form action={signOut}>
      <button
        type="submit"
        className="cursor-pointer underline decoration-rule-2 underline-offset-[0.2em] hover:decoration-accent"
      >
        Keluar
      </button>
    </form>
  );
}
