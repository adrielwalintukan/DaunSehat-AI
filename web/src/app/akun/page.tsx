import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { signOut } from "@/features/auth/actions";
import { currentUser } from "@/features/auth/supabase-server";
import { DeleteAccount } from "@/features/fields/delete-account";

export const metadata: Metadata = { title: "Akun | DaunSehat AI" };

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-4 py-8 md:px-8 md:py-12">
      <h1 className="text-4xl md:text-5xl">Akun</h1>
      <Suspense fallback={<p className="text-muted">Memuat akun…</p>}>
        <AccountBody />
      </Suspense>
    </main>
  );
}

async function AccountBody() {
  const user = await currentUser();
  if (!user) redirect("/masuk");
  return (
    <>
      <section className="space-y-3">
        <p>
          Masuk sebagai <strong>{String(user.email ?? "")}</strong>.
        </p>
        <p className="flex flex-wrap gap-5 text-sm">
          <Link href="/riwayat">Riwayat scan</Link>
          <Link href="/lahan">Lahan</Link>
        </p>
        <form action={signOut}>
          <button type="submit" className="btn">
            Keluar
          </button>
        </form>
      </section>
      <section
        aria-labelledby="delete-title"
        className="space-y-3 border-t border-rule pt-6"
      >
        <h2 id="delete-title" className="text-2xl">
          Hapus akun
        </h2>
        <p className="max-w-prose">
          Semua foto, scan, lahan, dan chat Anda dihapus permanen dari server,
          lalu akun Anda dihapus. Tindakan ini tidak bisa dibatalkan.
        </p>
        <DeleteAccount />
      </section>
    </>
  );
}
