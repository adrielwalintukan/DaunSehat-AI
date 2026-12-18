"use client";

import { MotionConfig, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { preload } from "react-dom";

import { SAMPLES } from "@/features/samples/samples";
import { CATALOG, CROP_NAME, confidenceWords } from "@/features/scan/catalog";
import { PhotoStage } from "@/features/scan/photo-stage";
import { CandidateList } from "@/features/scan/result-panel";

const SAMPLE = SAMPLES.find((s) => s.id === "jagung-hawar")!;
const CAM = { map: Float32Array.from(SAMPLE.cam), side: SAMPLE.camSide };
const SWEEP_MS = 1600; // tiga sapuan --dur-long

/** Demo scan di hero: hasil nyata model untuk satu foto contoh, diputar sekali saat terlihat. */
export function HeroDemo() {
  // Foto ini elemen LCP di landing: minta lebih awal dengan prioritas tinggi.
  preload(SAMPLE.photo, { as: "image", fetchPriority: "high" });
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const reduced = useReducedMotion();
  const [done, setDone] = useState(false);
  const shown = done || Boolean(reduced);

  useEffect(() => {
    if (!inView || reduced) return;
    const t = setTimeout(() => setDone(true), SWEEP_MS);
    return () => clearTimeout(t);
  }, [inView, reduced]);

  const top = CATALOG[SAMPLE.top3[0].classId];
  return (
    <MotionConfig reducedMotion="user">
      <div ref={ref} className="space-y-5">
        <PhotoStage
          photoUrl={SAMPLE.photo}
          analyzing={inView && !shown}
          cam={shown ? CAM : undefined}
          heatLabel={`Heatmap: area yang paling memengaruhi dugaan ${top.name.id}`}
        />
        <div aria-live="polite" className="min-h-40">
          {shown && (
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted">
                  {CROP_NAME[top.crop]},{" "}
                  {confidenceWords(SAMPLE.top3[0].prob).toLowerCase()}
                </p>
                <p className="mt-1 font-display text-3xl text-ink">
                  {top.name.id}
                </p>
              </div>
              <CandidateList top3={SAMPLE.top3} />
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
