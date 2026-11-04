import { describe, expect, it } from "vitest";

import { cam, hottest, softmax, toTensor, topK } from "./inference";

describe("toTensor", () => {
  it("memisah kanal RGB ke NCHW dan menormalisasi dengan mean/std ImageNet", () => {
    // 2x2: piksel 0 merah, piksel 3 biru, sisanya hitam; alpha diabaikan
    const rgba = new Uint8ClampedArray(16);
    rgba.set([255, 0, 0, 255], 0);
    rgba.set([0, 0, 255, 255], 12);
    const t = toTensor(rgba, 2);
    expect(t.length).toBe(12);
    expect(t[0]).toBeCloseTo((1 - 0.485) / 0.229, 5); // R piksel 0
    expect(t[4]).toBeCloseTo(-0.456 / 0.224, 5); // G piksel 0
    expect(t[11]).toBeCloseTo((1 - 0.406) / 0.225, 5); // B piksel 3
  });
});

describe("softmax + topK", () => {
  it("menjumlah 1, stabil untuk logit besar, dan urut menurun", () => {
    const p = softmax([1000, 1001, 999, 0]);
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    const top = topK(p, 3);
    expect(top.map((c) => c.classId)).toEqual([1, 0, 2]);
    expect(top[0].prob).toBeGreaterThan(top[1].prob);
  });
});

describe("cam", () => {
  it("menjumlah fitur berbobot kelas, ReLU, lalu normalisasi ke 0..1", () => {
    // 2 kanal, peta 2x2; kelas 1 hanya memakai kanal 0 dengan bobot -1 (semua negatif -> nol)
    const features = new Float32Array([1, 2, 3, 4, 4, 0, 0, 0]);
    const weight = new Float32Array([1, 0.5, -1, 0]);
    expect(Array.from(cam(features, weight, 2, 0))).toEqual([
      0.75, 0.5, 0.75, 1,
    ]);
    expect(Array.from(cam(features, weight, 2, 1))).toEqual([0, 0, 0, 0]);
  });

  it("hottest mengembalikan pusat sel terpanas", () => {
    expect(hottest(new Float32Array([0, 0, 0, 1]), 2)).toEqual({
      x: 0.75,
      y: 0.75,
    });
  });
});
