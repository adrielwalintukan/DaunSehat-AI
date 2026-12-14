import { createClient as createSupabase } from "@supabase/supabase-js";

import type { MapRow } from "./map-data";

/**
 * Agregat peta dari disease_map() dengan publishable key tanpa sesi: data peta sama untuk semua orang,
 * dan fungsi itu sendiri yang menegakkan ambang >= 3 pengguna. null = Supabase belum disiapkan atau gagal.
 */
export async function loadMapRows(): Promise<MapRow[] | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const supabase = createSupabase(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("disease_map");
  if (error) {
    console.error("disease_map", error);
    return null;
  }
  return data as MapRow[];
}
