import { describe, expect, it } from "vitest";

import { toCells, toGeoJson } from "./map-data";

describe("toCells", () => {
  it("menggabungkan penyakit per sel dan mengurutkan dari laporan terbanyak", () => {
    const cells = toCells([
      {
        grid_lat: 1.45,
        grid_lng: 124.85,
        class_key: "rice_blast",
        reports: 3,
        users: 3,
      },
      {
        grid_lat: 1.45,
        grid_lng: 124.85,
        class_key: "tomato_late_blight",
        reports: 5,
        users: 4,
      },
      {
        grid_lat: -6.2,
        grid_lng: 106.85,
        class_key: "rice_blast",
        reports: 4,
        users: 3,
      },
    ]);
    expect(cells).toHaveLength(2);
    expect(cells[0]).toMatchObject({ lat: 1.45, lng: 124.85, reports: 8 });
    expect(cells[0].diseases.map((d) => d.key)).toEqual([
      "tomato_late_blight",
      "rice_blast",
    ]);
    expect(cells[0].diseases[1].name).not.toBe("rice_blast");
  });

  it("GeoJSON memakai urutan [lng, lat] dan tidak membawa data pengguna", () => {
    const geo = toGeoJson(
      toCells([
        {
          grid_lat: 1.45,
          grid_lng: 124.85,
          class_key: "rice_blast",
          reports: 3,
          users: 3,
        },
      ]),
    );
    expect(geo.features[0].geometry.coordinates).toEqual([124.85, 1.45]);
    expect(Object.keys(geo.features[0].properties).sort()).toEqual([
      "reports",
      "top",
    ]);
  });
});
