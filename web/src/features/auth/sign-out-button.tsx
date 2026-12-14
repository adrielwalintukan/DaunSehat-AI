"use client";

import { clearLocalData } from "@/features/offline/store";

import { signOut } from "./actions";

/** Keluar: antrean offline dan cache lahan di HP dihapus dulu (Docs/security-privacy.md §4). */
export function SignOutButton() {
  return (
    <form
      action={async () => {
        await clearLocalData().catch(() => {});
        await signOut();
      }}
    >
      <button type="submit" className="btn">
        Keluar
      </button>
    </form>
  );
}
