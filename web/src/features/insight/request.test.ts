import { describe, expect, it } from "vitest";

import {
  insightPrompt,
  parseContext,
  parseMessages,
  parsePhoto,
} from "./request";

const ctx = {
  top3: [
    { classId: 0, prob: 0.9 },
    { classId: 1, prob: 0.06 },
  ],
  unsure: false,
};
const jpeg = (n: number) =>
  "data:image/jpeg;base64," +
  Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(n)]).toString(
    "base64",
  );

describe("parseContext", () => {
  it("menerima hasil scan yang valid", () => {
    expect(parseContext(ctx)).toEqual(ctx);
  });
  it("menolak classId di luar katalog, prob tidak wajar, dan bentuk lain", () => {
    expect(parseContext({ ...ctx, top3: [{ classId: 999, prob: 0.5 }] })).toBe(
      null,
    );
    expect(parseContext({ ...ctx, top3: [{ classId: 0, prob: 2 }] })).toBe(
      null,
    );
    expect(parseContext({ ...ctx, top3: [] })).toBe(null);
    expect(parseContext({ top3: ctx.top3 })).toBe(null);
    expect(parseContext(null)).toBe(null);
  });
});

describe("parsePhoto", () => {
  it("menerima JPEG kecil", () => {
    expect(parsePhoto(jpeg(100))).toBeTruthy();
  });
  it("menolak bukan JPEG, PNG berlabel JPEG, dan foto terlalu besar", () => {
    expect(parsePhoto("data:image/png;base64,AAAA")).toBe(null);
    expect(
      parsePhoto(
        "data:image/jpeg;base64," + Buffer.from("PNG!").toString("base64"),
      ),
    ).toBe(null);
    expect(parsePhoto(jpeg(400_000))).toBe(null);
  });
});

describe("parseMessages", () => {
  it("menerima riwayat yang diakhiri pesan pengguna", () => {
    const m = [
      { role: "model", text: "Penjelasan" },
      { role: "user", text: "Kapan disemprot?" },
    ];
    expect(parseMessages(m)).toEqual(m);
  });
  it("menolak peran asing, pesan kosong/kepanjangan, dan akhir bukan pengguna", () => {
    expect(parseMessages([{ role: "system", text: "x" }])).toBe(null);
    expect(parseMessages([{ role: "user", text: "  " }])).toBe(null);
    expect(parseMessages([{ role: "user", text: "a".repeat(1001) }])).toBe(
      null,
    );
    expect(parseMessages([{ role: "model", text: "x" }])).toBe(null);
    expect(parseMessages(Array(21).fill({ role: "user", text: "x" }))).toBe(
      null,
    );
  });
});

describe("insightPrompt", () => {
  it("tidak meminta tebakan penyakit saat tidak yakin", () => {
    expect(insightPrompt({ ...ctx, unsure: true })).toContain(
      "Jangan menebak penyakitnya",
    );
    expect(insightPrompt(ctx)).toContain("Kapan harus menghubungi PPL");
  });
});
