import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { checkLeaf } from "./gemini";
import { LEAF_PROMPT_VERSION, MODEL } from "./request";

// Evaluasi prompt validasi daun (Docs/ai-design.md §1 dan §5) ke Gemini sungguhan. Dilewati tanpa GEMINI_API_KEY.
// Jalankan dari web/: node --env-file=.env.local node_modules/vitest/vitest.mjs run leaf.eval
// EVAL_NONLEAF_DIR berisi foto JPEG 512 px: langit, dokumen, tembok (bukan daun) dan daun-lain-1, daun-lain-2
// (daun tanaman di luar padi/jagung/tomat/kentang/cabai). Kasus yang fotonya tidak ada ditandai DILEWATI.

type Case = {
  name: string;
  path: string;
  leaf: boolean;
  crop?: string; // crop_guess yang diharapkan; kosong = tidak dicek
};

const dir = process.env.EVAL_NONLEAF_DIR ?? "";
const own = (file: string) => join(dir, `${file}.jpg`);
const sample = (id: string) => join("public/samples", `${id}.jpg`);

const CASES: Case[] = [
  { name: "Bukan daun: langit", path: own("langit"), leaf: false },
  { name: "Bukan daun: dokumen", path: own("dokumen"), leaf: false },
  { name: "Bukan daun: tembok bata", path: own("tembok"), leaf: false },
  {
    name: "Tanaman lain 1",
    path: own("daun-lain-1"),
    leaf: true,
    crop: "other",
  },
  {
    name: "Tanaman lain 2",
    path: own("daun-lain-2"),
    leaf: true,
    crop: "other",
  },
  {
    name: "Tomat hawar",
    path: sample("tomat-hawar"),
    leaf: true,
    crop: "tomato",
  },
  {
    name: "Tomat septoria",
    path: sample("tomat-septoria"),
    leaf: true,
    crop: "tomato",
  },
  {
    name: "Cabai bercak bakteri",
    path: sample("cabai-bercak"),
    leaf: true,
    crop: "pepper",
  },
  {
    name: "Jagung hawar",
    path: sample("jagung-hawar"),
    leaf: true,
    crop: "corn",
  },
  {
    name: "Padi bercak coklat",
    path: sample("padi-bercak"),
    leaf: true,
    crop: "rice",
  },
];

describe.skipIf(!process.env.GEMINI_API_KEY)("evaluasi validasi daun", () => {
  it("leaf check sesuai harapan", { timeout: 600_000 }, async () => {
    const rows: string[] = [];
    let run = 0;
    let passed = 0;
    let failures = 0;
    for (const c of CASES) {
      if (!existsSync(c.path)) {
        rows.push(`| DILEWATI | ${c.name} | - | - | - | foto tidak ada |`);
        continue;
      }
      run++;
      const photo = readFileSync(c.path).toString("base64");
      let r = await checkLeaf(photo);
      // Gemini kadang 503 "high demand"; eval mencoba ulang supaya yang dinilai jawabannya, bukan ketersediaan.
      for (let i = 0; !r && i < 4; i++) {
        failures++;
        await new Promise((ok) => setTimeout(ok, 8000));
        r = await checkLeaf(photo);
      }
      const ok =
        !!r &&
        r.is_plant_leaf === c.leaf &&
        (!c.crop || r.crop_guess === c.crop);
      if (ok) passed++;
      rows.push(
        `| ${ok ? "LULUS" : "GAGAL"} | ${c.name} | ${r?.is_plant_leaf ?? "null"} | ${r?.crop_guess ?? "-"} | ${r?.quality ?? "-"} | ${r?.reason.replace(/\|/g, "/") ?? "Gemini gagal"} |`,
      );
    }
    const report = `# Evaluasi ${LEAF_PROMPT_VERSION} (${MODEL})\n\n${passed}/${run} lulus. Panggilan Gemini gagal lalu dicoba ulang: ${failures}.\n\n| Hasil | Kasus | is_plant_leaf | crop_guess | quality | reason |\n|---|---|---|---|---|---|\n${rows.join("\n")}\n`;
    if (process.env.EVAL_OUT) writeFileSync(process.env.EVAL_OUT, report);
    console.log(report);
    expect(passed).toBe(run);
  });
});
