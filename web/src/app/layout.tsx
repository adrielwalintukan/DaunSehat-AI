import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Newsreader, Vollkorn } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";

import { AuthNav } from "@/features/auth/auth-nav";
import { OfflineSync } from "@/features/offline/offline-sync";

import "./globals.css";

const vollkorn = Vollkorn({
  variable: "--font-vollkorn",
  subsets: ["latin"],
  weight: "600",
});
const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
  weight: ["400", "500"],
});
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "DaunSehat AI",
  description:
    "Foto daun tanaman, lihat kemungkinan penyakitnya dan cara menanganinya.",
  appleWebApp: { capable: true, title: "DaunSehat", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-icon.png" },
};

// Warna token --color-paper terang dan gelap (globals.css), dalam hex.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3eedd" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1d10" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${vollkorn.variable} ${hanken.variable} ${newsreader.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">
        <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4 md:px-8">
          <Link href="/" className="font-display text-xl text-ink no-underline">
            DaunSehat AI
          </Link>
          {/* Di HP nav selalu di baris sendiri, supaya tautan akun yang dimuat belakangan tidak menggeser halaman (CLS). */}
          <nav
            aria-label="Utama"
            className="flex w-full gap-5 text-sm sm:w-auto"
          >
            <Link href="/scan">Scan</Link>
            <Link href="/peta">Peta</Link>
            <Link href="/tentang-model">Tentang model</Link>
            <Suspense fallback={null}>
              <AuthNav />
            </Suspense>
          </nav>
        </header>
        <OfflineSync />
        {children}
        {/* Ringkas: peringatan "bukan diagnosis" sudah ada di landing dan di hasil scan. */}
        <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-sm md:px-8">
          <Link href="/privasi">Privasi</Link>
        </footer>
      </body>
    </html>
  );
}
