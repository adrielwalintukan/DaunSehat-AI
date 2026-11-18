import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { LoginForm } from "@/features/auth/login-form";
import { authEnabled, currentUser } from "@/features/auth/supabase-server";

export const metadata: Metadata = { title: "Masuk | DaunSehat AI" };

export default function LoginPage({ searchParams }: PageProps<"/masuk">) {
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-6 px-4 py-8 md:py-16">
      <div className="space-y-3">
        <h1 className="text-4xl">Masuk</h1>
        <p>
          Scan tetap bisa dipakai tanpa akun. Akun dibutuhkan untuk penjelasan
          dan chat penyuluh AI. Masuk sekali di perangkat ini, tanpa kata sandi;
          sesi tetap tersimpan sampai Anda menekan Keluar.
        </p>
      </div>
      <Suspense fallback={null}>
        <LoginBody searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

/** Bagian yang bergantung pada sesi dan URL; kerangka halaman di atas tetap di-prerender. */
async function LoginBody({
  searchParams,
}: Pick<PageProps<"/masuk">, "searchParams">) {
  if (await currentUser()) redirect("/scan");
  const failed = (await searchParams).gagal === "1";
  return (
    <>
      {failed && (
        <p role="alert" className="rounded-card bg-clay p-4">
          Gagal masuk. Tautan mungkin sudah tidak berlaku, dibuka di browser
          lain, atau izin Google dibatalkan. Coba lagi di bawah.
        </p>
      )}
      {authEnabled ? (
        // Tombol Google hanya tampil setelah provider Google diaktifkan di Supabase (README).
        <LoginForm google={process.env.GOOGLE_AUTH_ENABLED === "true"} />
      ) : (
        <p className="rounded-card bg-paper-2 p-4">
          Fitur akun belum disiapkan di server ini.
        </p>
      )}
    </>
  );
}
