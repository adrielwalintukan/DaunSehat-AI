import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privasi | DaunSehat AI" };

// Ringkasan Docs/security-privacy.md dalam bahasa sehari-hari. Ubah keduanya bersamaan.
const ROWS: [what: string, where: string][] = [
  [
    "Foto saat scan tanpa menyimpan",
    "Hanya di memori browser Anda. Tidak dikirim ke server mana pun.",
  ],
  [
    "Scan yang Anda simpan",
    "Foto 512 px dan hasilnya di akun Anda (Supabase). Hanya Anda yang bisa melihatnya.",
  ],
  [
    "Scan yang menunggu internet",
    "Di HP Anda sampai terkirim. Dihapus saat Anda menekan Keluar.",
  ],
  [
    "Lokasi",
    "Hanya bila Anda mencentang “Bagikan ke peta”. Dibulatkan di HP ke kotak sekitar 5 km sebelum dikirim; koordinat asli tidak pernah dikirim.",
  ],
  ["Email", "Untuk masuk. Tidak dipakai untuk mengirim promosi."],
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-10 px-4 py-8 md:px-8 md:py-12">
      <div className="max-w-prose space-y-3">
        <h1 className="text-4xl md:text-5xl">Privasi</h1>
        <p>
          Scan daun berjalan di HP Anda. Data baru dikirim bila Anda memilih
          menyimpan scan, meminta penjelasan AI, atau membagikan lokasi ke peta.
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="text-2xl">Data apa, disimpan di mana</h2>
        <dl className="divide-y divide-rule border-y border-rule">
          {ROWS.map(([what, where]) => (
            <div
              key={what}
              className="grid gap-1 py-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:gap-6"
            >
              <dt className="font-medium text-ink">{what}</dt>
              <dd>{where}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="max-w-prose space-y-3">
        <h2 className="text-2xl">Pihak lain yang menerima data</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Google Gemini</strong> menerima foto dan hasil scan saat
            Anda menyimpan scan (untuk memeriksa bahwa foto memang daun) atau
            meminta penjelasan dan chat AI. Hanya untuk pengguna yang masuk.
          </li>
          <li>
            <strong>Supabase</strong> menyimpan akun, scan, lahan, dan chat
            Anda.
          </li>
          <li>
            <strong>Hugging Face</strong> melayani unduhan model AI, seperti
            unduhan berkas biasa.
          </li>
          <li>
            <strong>OpenFreeMap</strong> melayani gambar peta saat Anda membuka
            halaman Peta.
          </li>
        </ul>
      </section>

      <section className="max-w-prose space-y-3">
        <h2 className="text-2xl">Peta sebaran</h2>
        <p>
          Peta hanya menampilkan jumlah gabungan. Satu penyakit di satu kotak
          baru tampil bila dilaporkan sedikitnya tiga orang berbeda dalam 90
          hari terakhir. Nama, email, dan waktu persis tidak pernah tampil.
        </p>
      </section>

      <section className="max-w-prose space-y-3">
        <h2 className="text-2xl">Menghapus data</h2>
        <p>
          Satu scan bisa dihapus dari halaman detailnya. Menghapus lahan tidak
          menghapus scan di dalamnya. Di halaman <Link href="/akun">Akun</Link>{" "}
          Anda bisa menghapus akun beserta semua foto, scan, lahan, dan chat
          secara permanen.
        </p>
      </section>
    </main>
  );
}
