"use client";

import Link from "next/link";
import { useState } from "react";

import { useOnline } from "@/features/offline/use-online";
import type { Prediction } from "@/features/scan/use-classifier";

import type { ChatMessage } from "./request";

type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "error"; message: string; login?: boolean };

const ERRORS: Record<number, string> = {
  401: "Masuk dulu untuk memakai penjelasan dan chat AI.",
  429: "Kuota AI hari ini sudah habis (20 permintaan). Kuota kembali pukul 00.00 WITA.",
  404: "Scan ini tidak ditemukan. Mungkin sudah dihapus.",
  503: "Fitur AI belum disiapkan di server ini.",
};

/** Scan yang sedang tampil (belum disimpan) atau scan tersimpan di riwayat (M4). */
export type AiSource =
  | { kind: "live"; prediction: Prediction; photoUrl: string }
  | { kind: "saved"; scanId: string; messages: ChatMessage[] };

/** POST lalu baca teks streaming sedikit demi sedikit ke onText. */
async function stream(
  url: string,
  body: object,
  onText: (text: string) => void,
): Promise<{ quota?: string }> {
  if (!navigator.onLine)
    throw new AiError(0, "Penjelasan AI butuh koneksi internet.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body)
    throw new AiError(
      res.status,
      ERRORS[res.status] ?? "Penjelasan AI gagal. Coba lagi sebentar lagi.",
    );
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += value;
    onText(text);
  }
  const used = res.headers.get("X-Quota-Used");
  const limit = res.headers.get("X-Quota-Limit");
  return {
    quota: used && limit ? `${Number(limit) - Number(used)}` : undefined,
  };
}

class AiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Penjelasan Gemini lalu chat lanjutan. Untuk scan yang belum disimpan, riwayat hanya ada di browser;
 * untuk scan tersimpan, server membaca dan menyimpan riwayat di chat_messages.
 */
export function AiPanel({ source }: { source: AiSource }) {
  const [messages, setMessages] = useState<ChatMessage[]>(
    source.kind === "saved" ? source.messages : [],
  );
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [left, setLeft] = useState<string>();
  const [draft, setDraft] = useState("");
  const scan =
    source.kind === "live"
      ? { top3: source.prediction.top3, unsure: source.prediction.unsure }
      : undefined;
  const base = source.kind === "saved" ? `/api/scans/${source.scanId}` : "/api";

  async function run(url: string, body: object, history: ChatMessage[]) {
    setStatus({ kind: "busy" });
    try {
      const { quota } = await stream(url, body, (text) =>
        setMessages([...history, { role: "model", text }]),
      );
      setLeft(quota);
      setStatus({ kind: "idle" });
    } catch (e) {
      // Kembalikan pertanyaan yang gagal ke kolom isian supaya bisa dikirim ulang.
      const chat = history.length > 0;
      setMessages(chat ? history.slice(0, -1) : []);
      if (chat) setDraft(history.at(-1)!.text);
      setStatus({
        kind: "error",
        message:
          // Selain AiError (mis. stream putus karena Gemini 503), pesan bawaan browser berbahasa Inggris.
          e instanceof AiError
            ? e.message
            : "Jawaban AI terputus. Coba lagi sebentar lagi.",
        login: e instanceof AiError && e.status === 401,
      });
    }
  }

  const explain = () =>
    run(
      `${base}/insight`,
      source.kind === "live" ? { ...scan, photo: source.photoUrl } : {},
      [],
    );

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || status.kind === "busy") return;
    // Teks model dibatasi server 4000 karakter per pesan.
    const history: ChatMessage[] = [
      ...messages.map((m) => ({ ...m, text: m.text.slice(0, 4000) })),
      { role: "user", text },
    ];
    setDraft("");
    setMessages(history);
    run(
      `${base}/chat`,
      source.kind === "live"
        ? { ...scan, messages: history.slice(-20) }
        : { text },
      history,
    );
  }

  const online = useOnline();
  const busy = status.kind === "busy";
  return (
    <section
      aria-labelledby="ai-title"
      className="space-y-4 border-t border-rule pt-6"
    >
      <h2 id="ai-title" className="text-2xl">
        Penjelasan penyuluh AI
      </h2>

      {messages.length === 0 && (
        <>
          <p className="text-sm text-muted">
            Foto dan hasil di atas dikirim ke Gemini untuk dijelaskan dalam
            bahasa sehari-hari. Lokasi Anda tidak ikut dikirim.
            {source.kind === "saved" &&
              " Penjelasan dan chat tersimpan di riwayat scan ini."}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={explain}
            disabled={busy || !online}
          >
            {busy ? "Menyusun penjelasan…" : "Minta penjelasan AI"}
          </button>
        </>
      )}

      {messages.length > 0 && (
        <ol aria-live="polite" className="space-y-4">
          {messages.map((m, i) => (
            <li
              key={i}
              className={
                m.role === "model"
                  ? "whitespace-pre-line"
                  : "ml-8 whitespace-pre-line rounded-card bg-paper-2 p-3"
              }
            >
              <span className="sr-only">
                {m.role === "model" ? "Penyuluh AI: " : "Anda: "}
              </span>
              {m.text}
            </li>
          ))}
        </ol>
      )}

      {status.kind === "error" && (
        <p role="alert" className="rounded-card bg-clay p-4 text-sm">
          {status.message}{" "}
          {status.login && <Link href="/masuk">Masuk sekarang</Link>}
        </p>
      )}

      {messages.length > 0 && (
        <form onSubmit={send} className="space-y-2">
          <label htmlFor="chat-input" className="block font-medium text-ink">
            Tanya lanjutan
          </label>
          <textarea
            id="chat-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="Mis. daun yang sakit dibuang ke mana?"
            className="min-h-11 w-full rounded-card border border-rule-2 bg-paper px-3 py-2 text-ink"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              className="btn"
              disabled={busy || !draft.trim() || !online}
            >
              {busy ? "Menunggu jawaban…" : "Kirim"}
            </button>
            {left !== undefined && (
              <span className="num text-sm text-muted">
                Sisa kuota AI hari ini: {left}
              </span>
            )}
          </div>
        </form>
      )}

      {!online && (
        <p className="text-sm">
          Penjelasan dan chat AI butuh internet. Hasil scan dan kartu penyakit
          di atas tetap bisa dibaca.
        </p>
      )}

      <p className="font-caption text-sm text-muted">
        Jawaban AI bisa keliru. Untuk pestisida, ikuti label dan anjuran PPL.
      </p>
    </section>
  );
}
