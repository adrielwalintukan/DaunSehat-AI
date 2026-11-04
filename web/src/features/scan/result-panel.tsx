"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect } from "react";

import { CATALOG, CROP_NAME, confidenceWords } from "./catalog";
import type { Candidate } from "./inference";
import type { Prediction } from "./use-classifier";

function CountUp({ value }: { value: number }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => `${Math.round(v)}%`);
  useEffect(() => {
    const controls = animate(mv, value, {
      duration: 0.52,
      ease: [0.22, 1, 0.36, 1],
    });
    return () => controls.stop();
  }, [mv, value]);
  return <motion.span className="num">{text}</motion.span>;
}

/** Tiga kandidat teratas sebagai baris bergaris dengan bar keyakinan. */
export function CandidateList({ top3 }: { top3: Candidate[] }) {
  return (
    <ol className="divide-y divide-rule border-y border-rule">
      {top3.map((c, i) => {
        const e = CATALOG[c.classId];
        return (
          <li key={c.classId} className="py-3">
            <div className="flex items-baseline justify-between gap-4">
              <span className={i === 0 ? "font-medium text-ink" : ""}>
                {e.name.id}{" "}
                <span className="text-sm text-muted">{CROP_NAME[e.crop]}</span>
              </span>
              <CountUp value={c.prob * 100} />
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-paper-3">
              <motion.div
                className={`h-full origin-left ${i === 0 ? "bg-accent" : "bg-rule-2"}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: c.prob }}
                transition={{
                  duration: 0.52,
                  delay: i * 0.06,
                  ease: [0.22, 1, 0.36, 1],
                }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function ResultPanel({
  prediction,
  onRetake,
}: {
  prediction: Prediction;
  onRetake: () => void;
}) {
  if (prediction.unsure) {
    return (
      <section aria-live="polite" className="rounded-card bg-clay p-5">
        <h2 className="text-2xl">Tidak yakin</h2>
        <p className="mt-2">
          AI belum bisa mengenali daun ini dengan cukup yakin. Coba potret
          ulang:
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li>satu daun saja, memenuhi bingkai</li>
          <li>cahaya terang, tanpa bayangan tajam</li>
          <li>latar polos bila bisa</li>
        </ul>
        <button
          type="button"
          onClick={onRetake}
          className="btn btn-primary mt-4"
        >
          Potret ulang
        </button>
      </section>
    );
  }

  const [first] = prediction.top3;
  const entry = CATALOG[first.classId];
  return (
    <section aria-live="polite" className="space-y-6">
      <div>
        <p className="text-sm text-muted">
          {CROP_NAME[entry.crop]}, {confidenceWords(first.prob).toLowerCase()}
        </p>
        <h2 className="mt-1 text-4xl">{entry.name.id}</h2>
      </div>

      <CandidateList top3={prediction.top3} />

      <article className="space-y-3">
        <h3 className="text-xl">Gejala</h3>
        <p>{entry.symptoms.id}</p>
        <h3 className="text-xl">Yang bisa dilakukan</h3>
        <p>{entry.action.id}</p>
        {entry.pathogen && (
          <p className="font-caption text-sm text-muted">
            Penyebab: {entry.pathogen}
          </p>
        )}
        {!entry.reviewed && (
          <p className="font-caption text-sm text-muted">
            Teks ini belum ditinjau ahli.
          </p>
        )}
      </article>
    </section>
  );
}
