import { createClient, currentUser } from "@/features/auth/supabase-server";

/** Daftar lahan pengguna untuk pilihan "Simpan ke lahan" di halaman scan. 401 = tamu. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (!(await currentUser()))
    return Response.json({ code: "unauthorized" }, { status: 401, headers });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fields")
    .select("id, name, crop")
    .order("created_at", { ascending: true });
  if (error)
    return Response.json({ code: "load_failed" }, { status: 500, headers });
  return Response.json({ fields: data }, { headers });
}
