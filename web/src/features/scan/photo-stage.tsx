"use client";

import { motion } from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { heatLut, paintCam, paintMask } from "./heatmap";
import { hottest } from "./inference";
import type { Lesions } from "./lesions";

type Props = {
  photoUrl: string;
  analyzing: boolean;
  cam?: { map: Float32Array; side: number };
  heatLabel?: string;
  lesions?: Lesions;
};

/** Foto daun dengan garis analisis saat model berjalan, lalu heatmap CAM yang bisa digeser untuk dibandingkan. */
export function PhotoStage({
  photoUrl,
  analyzing,
  cam,
  heatLabel,
  lesions,
}: Props) {
  const [view, setView] = useState<"heat" | "spots">("heat");
  const showSpots = view === "spots" && lesions !== undefined;
  const canvas = useRef<HTMLCanvasElement>(null);
  const spots = useRef<HTMLCanvasElement>(null);
  const [split, setSplit] = useState(50); // persen dari kiri: kiri foto asli, kanan heatmap
  const dragging = useRef(false);

  useEffect(() => {
    if (cam && canvas.current)
      paintCam(canvas.current, cam.map, cam.side, heatLut(canvas.current));
    if (showSpots && spots.current)
      paintMask(spots.current, lesions.mask, lesions.side);
  }, [cam, showSpots, lesions]);

  const origin = cam ? hottest(cam.map, cam.side) : { x: 0.5, y: 0.5 };

  function moveTo(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    setSplit(
      Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)),
    );
  }

  function onKey(e: KeyboardEvent) {
    const step = { ArrowLeft: -5, ArrowRight: 5, Home: -100, End: 100 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    setSplit((s) => Math.min(100, Math.max(0, s + step)));
  }

  return (
    <figure className="space-y-2">
      <div
        className="relative aspect-square w-full touch-none select-none overflow-hidden rounded-card outline outline-1 -outline-offset-1 outline-rule"
        onPointerDown={(e) => {
          if (!cam || showSpots) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          moveTo(e);
        }}
        onPointerMove={(e) => dragging.current && moveTo(e)}
        onPointerUp={() => (dragging.current = false)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- data URL lokal, bukan aset yang dioptimasi */}
        <img
          src={photoUrl}
          alt="Foto daun yang dianalisis"
          className="size-full object-cover"
          draggable={false}
        />

        {analyzing && (
          <motion.div
            aria-hidden
            className="absolute inset-x-0 top-0 h-full"
            initial={{ y: "-2%" }}
            animate={{ y: "100%" }}
            transition={{
              duration: 0.52,
              ease: "easeInOut",
              repeat: Infinity,
              repeatType: "loop",
            }}
          >
            <div className="h-px w-full bg-accent-2" />
          </motion.div>
        )}

        {showSpots && (
          <motion.canvas
            ref={spots}
            role="img"
            aria-label={`${lesions.count} area bercak ditandai`}
            className="absolute inset-0 size-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          />
        )}

        {cam && !showSpots && (
          <>
            <motion.div
              className="absolute inset-0"
              style={{
                clipPath: `inset(0 0 0 ${split}%)`,
                transformOrigin: `${origin.x * 100}% ${origin.y * 100}%`,
              }}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
            >
              <canvas
                ref={canvas}
                className="size-full"
                role="img"
                aria-label={heatLabel}
              />
            </motion.div>
            <div
              role="slider"
              tabIndex={0}
              aria-label="Geser untuk membandingkan foto dan heatmap"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(split)}
              aria-valuetext={`${Math.round(100 - split)}% heatmap terlihat`}
              onKeyDown={onKey}
              className="absolute inset-y-0 w-11 -translate-x-1/2 cursor-ew-resize"
              style={{ left: `${split}%` }}
            >
              <div className="mx-auto h-full w-px bg-accent-ink" />
              <div className="absolute top-1/2 left-1/2 size-8 -translate-1/2 rounded-full border border-rule-2 bg-paper" />
            </div>
          </>
        )}
      </div>
      {lesions && cam && (
        <div
          role="group"
          aria-label="Tampilan foto"
          className="flex gap-2 pt-1"
        >
          {(
            [
              ["heat", "Heatmap"],
              ["spots", "Bercak"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => setView(value)}
              className={`btn min-h-9 px-4 py-1 text-sm ${view === value ? "btn-primary" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {cam && (
        <figcaption className="font-caption text-sm text-muted">
          {showSpots
            ? lesions.count === 0
              ? "Tidak ada bercak yang terdeteksi dari warna daun."
              : `Perkiraan dari warna daun: ${lesions.count} bercak, sekitar ${Math.max(1, Math.round(lesions.severity * 100))}% luas daun yang terlihat. Bukan pengukuran pasti.`
            : "Warna menandai area yang paling memengaruhi tebakan AI, bukan batas bercak."}
        </figcaption>
      )}
    </figure>
  );
}
