"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { syncQueue, type SyncOutcome } from "./queue";
import { sendQueued } from "./send";
import { QUEUE_EVENT, queueStore } from "./store";

const STOPPED: Record<NonNullable<SyncOutcome["stopped"]>, string> = {
  offline: "Menunggu internet.",
  unauthorized: "Masuk dulu supaya antrean bisa dikirim.",
  rate_limited: "Batas simpan per jam tercapai; dicoba lagi nanti.",
  server_error: "Server sedang bermasalah; dicoba lagi nanti.",
};

/**
 * Daftarkan service worker dan kirim antrean scan offline saat online (US-5). Dipasang sekali di layout;
 * hanya menampilkan sesuatu bila ada antrean atau scan yang ditolak.
 */
export function OfflineSync() {
  const [pending, setPending] = useState(0);
  const [stopped, setStopped] = useState<SyncOutcome["stopped"]>();
  const [rejected, setRejected] = useState<SyncOutcome["rejected"]>([]);
  const running = useRef(false);
  const lastStop = useRef<SyncOutcome["stopped"]>(undefined);

  const refresh = useCallback(async () => {
    setPending((await queueStore.values().catch(() => [])).length);
  }, []);

  const sync = useCallback(async () => {
    if (running.current) return;
    if (!navigator.onLine) {
      lastStop.current = "offline";
      setStopped("offline");
      return;
    }
    running.current = true;
    try {
      const out = await syncQueue(queueStore, sendQueued);
      lastStop.current = out.stopped;
      setStopped(out.stopped);
      if (out.rejected.length) setRejected((r) => [...r, ...out.rejected]);
    } catch {
      // IndexedDB tidak tersedia (mis. mode privat tertentu): tidak ada antrean untuk dikirim.
    } finally {
      running.current = false;
      await refresh();
    }
  }, [refresh]);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/sw.js").catch(() => {});

    const onQueue = () => {
      refresh();
      sync();
    };
    // Kirim ulang saat tab kembali dipakai (mis. setelah login di tab lain).
    const onVisible = () => document.visibilityState === "visible" && sync();
    window.addEventListener("online", sync);
    window.addEventListener(QUEUE_EVENT, onQueue);
    document.addEventListener("visibilitychange", onVisible);
    queueMicrotask(() => refresh().then(sync)); // kirim antrean yang tertinggal dari kunjungan sebelumnya
    // navigator.onLine bisa tetap true walau internet putus (Wi-Fi tanpa internet), sehingga event "online"
    // tidak pernah datang. Selama kiriman terakhir gagal karena jaringan, coba lagi berkala.
    const retry = setInterval(
      () => lastStop.current === "offline" && sync(),
      30_000,
    );
    return () => {
      clearInterval(retry);
      window.removeEventListener("online", sync);
      window.removeEventListener(QUEUE_EVENT, onQueue);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, sync]);

  if (pending === 0 && rejected.length === 0) return null;
  return (
    <div
      role="status"
      className="mx-auto w-full max-w-5xl px-4 text-sm md:px-8"
    >
      <div className="space-y-1 rounded-card bg-paper-2 p-3">
        {pending > 0 && (
          <p>
            <span className="num">{pending}</span> scan tersimpan di HP ini
            menunggu dikirim. {stopped && STOPPED[stopped]}{" "}
            {stopped === "unauthorized" && <Link href="/masuk">Masuk</Link>}
          </p>
        )}
        {rejected.map((r) => (
          <p key={r.id}>Satu scan dari antrean ditolak: {r.message}</p>
        ))}
        {rejected.length > 0 && (
          <button
            type="button"
            className="cursor-pointer underline decoration-rule-2 underline-offset-[0.2em]"
            onClick={() => setRejected([])}
          >
            Tutup pemberitahuan
          </button>
        )}
      </div>
    </div>
  );
}
