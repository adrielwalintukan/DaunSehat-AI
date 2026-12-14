import { createClient } from "@/features/auth/supabase-server";

const SIGNED_URL_SECONDS = 600; // signed URL berumur pendek (Docs/architecture.md §6)

/** Signed URL untuk banyak foto sekaligus; path yang gagal mendapat undefined. */
export async function signedUrls(
  paths: string[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!paths.length) return out;
  const supabase = await createClient();
  const { data } = await supabase.storage
    .from("scans")
    .createSignedUrls(paths, SIGNED_URL_SECONDS);
  for (const d of data ?? [])
    if (d.path && d.signedUrl) out.set(d.path, d.signedUrl);
  return out;
}

const DATE = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Makassar",
});

/** Waktu foto dalam WITA, sama dengan zona reset kuota. */
export const formatDate = (iso: string) => `${DATE.format(new Date(iso))} WITA`;
