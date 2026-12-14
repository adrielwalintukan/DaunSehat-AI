import { describe, expect, it } from "vitest";

import { isValidGrid, snapToGrid } from "./grid";

describe("snapToGrid", () => {
  it("membulatkan ke kelipatan 0,05 terdekat", () => {
    expect(snapToGrid(1.4748, 124.8421)).toEqual({ lat: 1.45, lng: 124.85 });
    expect(snapToGrid(-6.2088, 106.8456)).toEqual({ lat: -6.2, lng: 106.85 });
  });
  it("hasilnya selalu lolos pemeriksaan server", () => {
    for (let i = 0; i < 500; i++) {
      const lat = -10 + Math.random() * 15;
      const lng = 96 + Math.random() * 44;
      expect(isValidGrid(snapToGrid(lat, lng))).toBe(true);
    }
  });
});

describe("isValidGrid", () => {
  it("menolak koordinat yang belum dibulatkan", () => {
    expect(isValidGrid({ lat: 1.4748, lng: 124.85 })).toBe(false);
    expect(isValidGrid({ lat: 1.47, lng: 124.85 })).toBe(false);
  });
  it("menolak di luar Indonesia dan bukan angka", () => {
    expect(isValidGrid({ lat: 48.85, lng: 2.35 })).toBe(false);
    expect(isValidGrid({ lat: "1.45", lng: 124.85 })).toBe(false);
    expect(isValidGrid({ lat: NaN, lng: 124.85 })).toBe(false);
  });
});
