import { describe, expect, it } from "vitest";

import { findLesions } from "./lesions";

const SIDE = 64;
const GREEN = [60, 140, 50];
const BROWN = [110, 70, 40];
const SKY = [120, 170, 230];

function image(paint: (x: number, y: number) => number[]) {
  const rgba = new Uint8ClampedArray(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++)
      rgba.set([...paint(x, y), 255], (y * SIDE + x) * 4);
  return rgba;
}

const fullCam = new Float32Array(49).fill(1);

describe("findLesions", () => {
  it("menemukan dua bercak coklat di daun hijau beserta kotak dan luasnya", () => {
    const rgba = image((x, y) =>
      (x >= 10 && x < 20 && y >= 10 && y < 20) ||
      (x >= 40 && x < 46 && y >= 40 && y < 46)
        ? BROWN
        : GREEN,
    );
    const r = findLesions(rgba, SIDE, fullCam, 7);
    expect(r.count).toBe(2);
    expect(r.mask[15 * SIDE + 15]).toBe(1); // tengah bercak besar ikut terhitung
    expect(r.mask[30 * SIDE + 30]).toBe(0);
    expect(r.severity).toBeCloseTo((100 + 36) / (SIDE * SIDE), 5);
  });

  it("mengabaikan latar di luar daun dan area yang tidak dilihat model", () => {
    // Kiri daun hijau dengan bercak, kanan tanah coklat luas tanpa hijau di sekitarnya.
    const rgba = image((x, y) =>
      x >= 40 ? BROWN : x >= 10 && x < 16 && y >= 30 && y < 36 ? BROWN : GREEN,
    );
    const r = findLesions(rgba, SIDE, fullCam, 7);
    expect(r.count).toBe(1);
    expect(r.mask.slice(0).every((m, i) => !m || i % SIDE < 40)).toBe(true);

    // CAM nol di semua sel: tidak ada bercak yang dihitung.
    expect(findLesions(rgba, SIDE, new Float32Array(49), 7).count).toBe(0);
  });

  it("daun sehat tanpa bercak dan langit biru menghasilkan nol", () => {
    const rgba = image((x) => (x < 32 ? GREEN : SKY));
    const r = findLesions(rgba, SIDE, fullCam, 7);
    expect(r.count).toBe(0);
    expect(r.severity).toBe(0);
  });
});
