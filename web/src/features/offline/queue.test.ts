import { describe, expect, it } from "vitest";

import { syncQueue, type QueuedScan, type Store } from "./queue";

function memoryStore(
  items: QueuedScan[],
): Store & { map: Map<string, QueuedScan> } {
  const map = new Map(items.map((i) => [i.id, i]));
  return {
    map,
    values: async () => [...map.values()],
    set: async (i) => void map.set(i.id, i),
    del: async (id) => void map.delete(id),
  };
}

const item = (id: string, minute: number): QueuedScan => ({
  id,
  photo: new Blob(["x"]),
  prediction: {
    top3: [{ classId: 0, prob: 0.9 }],
    unsure: false,
    modelVersion: "v",
  },
  fieldId: null,
  grid: null,
  capturedAt: `2026-12-14T10:${String(minute).padStart(2, "0")}:00Z`,
});

describe("syncQueue", () => {
  it("mengirim dari foto terlama dan membuang yang berhasil", async () => {
    const store = memoryStore([item("b", 5), item("a", 1)]);
    const order: string[] = [];
    const out = await syncQueue(store, async (i) => {
      order.push(i.id);
      return { status: 201 };
    });
    expect(order).toEqual(["a", "b"]);
    expect(out.sent).toEqual(["a", "b"]);
    expect(store.map.size).toBe(0);
  });

  it("duplikat (200 dari server) dianggap terkirim", async () => {
    const store = memoryStore([item("a", 1)]);
    const out = await syncQueue(store, async () => ({ status: 200 }));
    expect(out.sent).toEqual(["a"]);
  });

  it("berhenti dan menyimpan sisa antrean saat jaringan putus", async () => {
    const store = memoryStore([item("a", 1), item("b", 2)]);
    let n = 0;
    const out = await syncQueue(store, async () =>
      n++ === 0 ? { status: 201 } : null,
    );
    expect(out).toMatchObject({ sent: ["a"], stopped: "offline" });
    expect([...store.map.keys()]).toEqual(["b"]);
  });

  it("berhenti tanpa membuang apa pun saat belum login atau kena rate limit", async () => {
    for (const [status, reason] of [
      [401, "unauthorized"],
      [429, "rate_limited"],
      [502, "server_error"],
    ] as const) {
      const store = memoryStore([item("a", 1)]);
      const out = await syncQueue(store, async () => ({ status }));
      expect(out.stopped).toBe(reason);
      expect(store.map.size).toBe(1);
    }
  });

  it("membuang scan yang ditolak permanen dan melanjutkan antrean", async () => {
    const store = memoryStore([item("a", 1), item("b", 2)]);
    const out = await syncQueue(store, async (i) =>
      i.id === "a" ? { status: 422, message: "Bukan daun." } : { status: 201 },
    );
    expect(out.rejected).toEqual([{ id: "a", message: "Bukan daun." }]);
    expect(out.sent).toEqual(["b"]);
    expect(store.map.size).toBe(0);
  });
});
