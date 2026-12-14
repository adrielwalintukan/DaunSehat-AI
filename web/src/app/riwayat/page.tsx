import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { createClient, currentUser } from "@/features/auth/supabase-server";
import { isUuid } from "@/features/fields/save-request";
import { formatDate, signedUrls } from "@/features/fields/history";
import { CATALOG, CROP_NAME, type Crop } from "@/features/scan/catalog";

export const metadata: Metadata = { title: "Riwayat scan | DaunSehat AI" };

const BY_KEY = new Map(CATALOG.map((e) => [e.key, e]));
const PAGE_SIZE = 60;

export default function HistoryPage({ searchParams }: PageProps<"/riwayat">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-4 py-8 md:px-8 md:py-12">
      <div className="space-y-3">
        <h1 className="text-4xl md:text-5xl">Riwayat scan</h1>
        <p className="max-w-prose">
          Scan yang Anda simpan, terbaru di atas. Hanya Anda yang bisa
          melihatnya.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted">Memuat riwayat…</p>}>
        <HistoryList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Field = { id: string; name: string; crop: Crop };
type Scan = {
  id: string;
  image_path: string;
  class_key: string;
  confidence: number;
  unsure: boolean;
  captured_at: string;
  field_id: string | null;
};

async function HistoryList({
  searchParams,
}: Pick<PageProps<"/riwayat">, "searchParams">) {
  if (!(await currentUser())) redirect("/masuk");
  const raw = (await searchParams).lahan;
  const fieldFilter = typeof raw === "string" && isUuid(raw) ? raw : null;

  const supabase = await createClient();
  let query = supabase
    .from("scans")
    .select(
      "id, image_path, class_key, confidence, unsure, captured_at, field_id",
    )
    .order("captured_at", { ascending: false })
    .limit(PAGE_SIZE);
  if (fieldFilter) query = query.eq("field_id", fieldFilter);
  const [scans, fields] = await Promise.all([
    query.returns<Scan[]>(),
    supabase
      .from("fields")
      .select("id, name, crop")
      .order("created_at")
      .returns<Field[]>(),
  ]);
  if (scans.error || fields.error)
    return (
      <p role="alert" className="rounded-card bg-clay p-4">
        Riwayat gagal dimuat. Muat ulang halaman ini.
      </p>
    );

  const fieldName = new Map(fields.data.map((f) => [f.id, f.name]));
  const urls = await signedUrls(scans.data.map((s) => s.image_path));

  return (
    <>
      {fields.data.length > 0 && (
        <nav
          aria-label="Saring per lahan"
          className="flex flex-wrap gap-2 text-sm"
        >
          <FilterLink href="/riwayat" active={!fieldFilter}>
            Semua
          </FilterLink>
          {fields.data.map((f) => (
            <FilterLink
              key={f.id}
              href={`/riwayat?lahan=${f.id}`}
              active={fieldFilter === f.id}
            >
              {f.name}
            </FilterLink>
          ))}
        </nav>
      )}

      {scans.data.length === 0 ? (
        <p className="rounded-card bg-paper-2 p-4">
          Belum ada scan tersimpan{fieldFilter ? " di lahan ini" : ""}.{" "}
          <Link href="/scan">Scan daun</Link>, lalu tekan &ldquo;Simpan
          scan&rdquo; di bawah hasilnya.
        </p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {scans.data.map((s) => {
            const e = BY_KEY.get(s.class_key);
            const url = urls.get(s.image_path);
            return (
              <li key={s.id}>
                <Link
                  href={`/riwayat/${s.id}`}
                  className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-4 py-3 text-ink no-underline hover:bg-paper-2"
                >
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- signed URL Supabase, berumur pendek
                    <img
                      src={url}
                      alt=""
                      width={64}
                      height={64}
                      className="size-16 rounded-card object-cover"
                    />
                  ) : (
                    <span className="size-16 rounded-card bg-paper-3" />
                  )}
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {s.unsure ? "Tidak yakin" : (e?.name.id ?? s.class_key)}
                    </span>
                    <span className="block text-sm text-muted">
                      {e && `${CROP_NAME[e.crop]}, `}
                      <span className="num">
                        {Math.round(s.confidence * 100)}%
                      </span>
                      {s.field_id && fieldName.has(s.field_id)
                        ? `, ${fieldName.get(s.field_id)}`
                        : ""}
                    </span>
                    <span className="block text-sm text-muted">
                      {formatDate(s.captured_at)}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {scans.data.length === PAGE_SIZE && (
        <p className="text-sm text-muted">
          Menampilkan {PAGE_SIZE} scan terbaru.
        </p>
      )}
    </>
  );
}

function FilterLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 items-center rounded-pill border px-4 no-underline ${
        active
          ? "border-accent bg-paper-3 font-medium"
          : "border-rule-2 hover:border-accent"
      }`}
    >
      {children}
    </Link>
  );
}
