"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { clearLocalData } from "../offline/store";

/** Hapus akun permanen (US-3). Pengguna harus mengetik HAPUS supaya tidak terhapus karena salah tekan. */
export function DeleteAccount() {
  const [confirm, setConfirm] = useState("");
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (confirm !== "HAPUS") return;
    setStatus("busy");
    const res = await fetch("/api/account", { method: "DELETE" }).catch(
      () => null,
    );
    if (!res || !res.ok) return setStatus("error");
    await clearLocalData().catch(() => {});
    router.replace("/");
    router.refresh();
  }

  return (
    <form onSubmit={remove} className="space-y-3">
      <label htmlFor="confirm-delete" className="block text-ink">
        Ketik <strong>HAPUS</strong> untuk mengonfirmasi
      </label>
      <input
        id="confirm-delete"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        autoComplete="off"
        className="min-h-11 w-full max-w-xs rounded-card border border-rule-2 bg-paper px-3 text-ink"
      />
      <div>
        <button
          type="submit"
          className="btn"
          disabled={confirm !== "HAPUS" || status === "busy"}
        >
          {status === "busy" ? "Menghapus…" : "Hapus akun dan semua data"}
        </button>
      </div>
      {status === "error" && (
        <p role="alert" className="rounded-card bg-clay p-3 text-sm">
          Akun gagal dihapus. Coba lagi sebentar lagi.
        </p>
      )}
    </form>
  );
}
