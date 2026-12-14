import { createClient, currentUser } from "@/features/auth/supabase-server";

const json = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Hapus akun (US-3): semua foto di Storage dihapus lebih dulu dengan sesi pengguna, lalu
 * delete_my_account() menghapus auth.users dan cascade ke semua tabel. Tanpa service role.
 */
export async function DELETE() {
  const user = await currentUser();
  if (!user) return json(401, { code: "unauthorized", message: "Masuk dulu." });
  const supabase = await createClient();
  const bucket = supabase.storage.from("scans");

  for (;;) {
    const { data, error } = await bucket.list(user.sub, { limit: 100 });
    if (error) {
      console.error("storage list", error);
      return json(500, {
        code: "delete_failed",
        message: "Foto gagal dihapus.",
      });
    }
    if (!data.length) break;
    const removed = await bucket.remove(
      data.map((f) => `${user.sub}/${f.name}`),
    );
    if (removed.error) {
      console.error("storage remove", removed.error);
      return json(500, {
        code: "delete_failed",
        message: "Foto gagal dihapus.",
      });
    }
  }

  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    console.error("delete_my_account", error);
    return json(500, { code: "delete_failed", message: "Akun gagal dihapus." });
  }
  await supabase.auth.signOut();
  return new Response(null, { status: 204 });
}
