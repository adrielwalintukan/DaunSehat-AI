"use client";

import { MotionConfig } from "motion/react";
import { useRef, useState } from "react";

import { CATALOG } from "./catalog";
import { prepareImage } from "./image";
import { PhotoStage } from "./photo-stage";
import { ResultPanel } from "./result-panel";
import { useClassifier, type Prediction } from "./use-classifier";

type State =
  | { step: "idle" }
  | { step: "analyzing"; photoUrl: string }
  | { step: "result"; photoUrl: string; prediction: Prediction }
  | { step: "error"; photoUrl?: string; message: string };

export function ScanScreen() {
  const classify = useClassifier();
  const [state, setState] = useState<State>({ step: "idle" });
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    let photoUrl: string | undefined;
    try {
      const prepared = await prepareImage(file);
      photoUrl = prepared.photoUrl;
      setState({ step: "analyzing", photoUrl });
      const prediction = await classify(prepared.pixels);
      setState({ step: "result", photoUrl, prediction });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setState({ step: "error", photoUrl, message });
    }
  }

  const pick = (input: React.RefObject<HTMLInputElement | null>) => {
    if (input.current) input.current.value = "";
    input.current?.click();
  };

  const photoUrl = state.step === "idle" ? undefined : state.photoUrl;
  const prediction = state.step === "result" ? state.prediction : undefined;
  const top =
    prediction && !prediction.unsure
      ? CATALOG[prediction.top3[0].classId]
      : undefined;

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12 md:px-8 md:py-12">
        <div className="space-y-4">
          {photoUrl ? (
            <PhotoStage
              photoUrl={photoUrl}
              analyzing={state.step === "analyzing"}
              cam={
                prediction && !prediction.unsure
                  ? { map: prediction.cam, side: prediction.camSide }
                  : undefined
              }
              heatLabel={
                top &&
                `Heatmap: area yang paling memengaruhi dugaan ${top.name.id}`
              }
            />
          ) : (
            <div className="grid aspect-square w-full place-items-center rounded-card bg-paper-2 p-8 text-center text-muted">
              Satu daun, cahaya terang, memenuhi bingkai.
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => pick(camera)}
              disabled={state.step === "analyzing"}
            >
              {photoUrl ? "Potret lagi" : "Potret daun"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => pick(gallery)}
              disabled={state.step === "analyzing"}
            >
              Pilih dari galeri
            </button>
          </div>
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          <input
            ref={gallery}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </div>

        {/* Di HP judul tampil di atas bingkai saat belum ada foto; setelah ada hasil, foto tetap di atas. */}
        <div
          className={
            state.step === "idle"
              ? "order-first space-y-6 md:order-none"
              : "space-y-6"
          }
        >
          {state.step === "idle" && (
            <div className="space-y-3">
              <h1 className="text-4xl md:text-5xl">Scan daun</h1>
              <p className="max-w-prose">
                Foto dianalisis langsung di HP Anda dan tidak dikirim ke server
                mana pun.
              </p>
            </div>
          )}
          {state.step === "analyzing" && (
            <p aria-live="polite" className="text-muted">
              Menganalisis daun…
            </p>
          )}
          {state.step === "error" && (
            <div role="alert" className="rounded-card bg-clay p-5">
              <h2 className="text-2xl">Analisis gagal</h2>
              <p className="mt-2">
                {state.message}. Periksa koneksi untuk pemakaian pertama, lalu
                coba lagi.
              </p>
            </div>
          )}
          {prediction && (
            <>
              {prediction.placeholder && (
                <p className="rounded-card bg-paper-2 p-4 text-sm">
                  Model sementara berbobot acak sedang dipakai, jadi hasil ini
                  belum bermakna.
                </p>
              )}
              <ResultPanel
                prediction={prediction}
                onRetake={() => pick(camera)}
              />
              <p className="num text-sm text-muted">
                Dianalisis di perangkat ini dalam {prediction.ms} ms.
              </p>
            </>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
