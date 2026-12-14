import { describe, expect, it } from "vitest";

import { parseSaveScan } from "./save-request";

const NOW = Date.parse("2026-12-14T10:00:00Z");
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const jpeg = (n = 10) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, ...new Array(n).fill(0)])], {
    type: "image/jpeg",
  });

function form(over: Record<string, string | Blob | null> = {}) {
  const base: Record<string, string | Blob | null> = {
    id: ID,
    photo: jpeg(),
    result: JSON.stringify({
      top3: [
        { classId: 1, prob: 0.2 },
        { classId: 0, prob: 0.7 },
      ],
      unsure: false,
      modelVersion: "effnetb0@e90fea70",
    }),
    capturedAt: "2026-12-14T09:00:00Z",
    shareToMap: "false",
    ...over,
  };
  const f = new FormData();
  for (const [k, v] of Object.entries(base)) if (v !== null) f.append(k, v);
  return f;
}

describe("parseSaveScan", () => {
  it("menerima scan valid dan menghitung class_key dari kandidat teratas", async () => {
    const s = await parseSaveScan(form(), NOW);
    expect(s).not.toBeNull();
    expect(s!.id).toBe(ID);
    expect(s!.context.top3[0]).toEqual({ classId: 0, prob: 0.7 });
    expect(s!.confidence).toBe(0.7);
    expect(s!.fieldId).toBeNull();
    expect(s!.grid).toBeNull();
  });

  it("menegakkan status Tidak yakin di bawah 50% walau klien bilang yakin", async () => {
    const result = JSON.stringify({
      top3: [{ classId: 0, prob: 0.4 }],
      unsure: false,
      modelVersion: "v",
    });
    expect((await parseSaveScan(form({ result }), NOW))!.context.unsure).toBe(
      true,
    );
  });

  it("menolak id bukan UUID, foto bukan JPEG, dan foto terlalu besar", async () => {
    expect(await parseSaveScan(form({ id: "1" }), NOW)).toBeNull();
    expect(
      await parseSaveScan(form({ photo: new Blob(["GIF89a......"]) }), NOW),
    ).toBeNull();
    expect(await parseSaveScan(form({ photo: jpeg(300_000) }), NOW)).toBeNull();
    expect(await parseSaveScan(form({ photo: "teks" }), NOW)).toBeNull();
  });

  it("menolak hasil prediksi yang rusak", async () => {
    expect(await parseSaveScan(form({ result: "{" }), NOW)).toBeNull();
    expect(
      await parseSaveScan(
        form({
          result: JSON.stringify({
            top3: [{ classId: 999, prob: 0.9 }],
            unsure: false,
            modelVersion: "v",
          }),
        }),
        NOW,
      ),
    ).toBeNull();
    expect(
      await parseSaveScan(
        form({
          result: JSON.stringify({
            top3: [{ classId: 0, prob: 0.9 }],
            unsure: false,
            modelVersion: "<script>",
          }),
        }),
        NOW,
      ),
    ).toBeNull();
  });

  it("menolak waktu foto dari masa depan atau tidak valid", async () => {
    expect(
      await parseSaveScan(form({ capturedAt: "2026-12-15T10:00:00Z" }), NOW),
    ).toBeNull();
    expect(
      await parseSaveScan(form({ capturedAt: "kemarin" }), NOW),
    ).toBeNull();
  });

  it("menolak fieldId bukan UUID", async () => {
    expect(await parseSaveScan(form({ fieldId: "lahan-1" }), NOW)).toBeNull();
    expect(
      (await parseSaveScan(form({ fieldId: "" }), NOW))!.fieldId,
    ).toBeNull();
  });

  it("bagikan ke peta wajib grid valid", async () => {
    expect(await parseSaveScan(form({ shareToMap: "true" }), NOW)).toBeNull();
    expect(
      await parseSaveScan(
        form({
          shareToMap: "true",
          grid: JSON.stringify({ lat: 1.4748, lng: 124.8421 }),
        }),
        NOW,
      ),
    ).toBeNull();
    const ok = await parseSaveScan(
      form({
        shareToMap: "true",
        grid: JSON.stringify({ lat: 1.45, lng: 124.85 }),
      }),
      NOW,
    );
    expect(ok!.grid).toEqual({ lat: 1.45, lng: 124.85 });
  });
});
