import Link from "next/link";

// Placeholder sampai landing dibangun (M2, PR berikutnya).
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-4 px-4 py-16 md:px-8">
      <h1 className="text-5xl">DaunSehat AI</h1>
      <p className="max-w-prose">
        Foto satu daun, lihat kemungkinan penyakitnya dan cara menanganinya.
      </p>
      <div>
        <Link href="/scan" className="btn btn-primary no-underline">
          Coba scan
        </Link>
      </div>
    </main>
  );
}
