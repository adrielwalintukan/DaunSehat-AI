import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const generateContentStream = vi.fn();

vi.mock("@/features/auth/supabase-server", () => ({
  createClient: async () => ({ rpc }),
  currentUser: async () => ({ sub: "u1" }),
}));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContentStream };
  },
}));

const { streamGemini } = await import("./gemini");

const quota = { used: 1, resetAt: "2026-12-16T00:00:00+08:00" };

async function* chunks(texts: string[], fail?: Error) {
  for (const text of texts) yield { text };
  if (fail) throw fail;
}

const refunds = () => rpc.mock.calls.filter(([fn]) => fn === "refund_quota");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  generateContentStream.mockReset();
});

describe("streamGemini", () => {
  it("jawaban lengkap tidak mengembalikan kuota", async () => {
    generateContentStream.mockResolvedValue(chunks(["Halo", " petani"]));
    const onDone = vi.fn().mockResolvedValue(undefined);
    const res = await streamGemini([], quota, 100, onDone);
    expect(await res.text()).toBe("Halo petani");
    expect(onDone).toHaveBeenCalledWith("Halo petani");
    expect(refunds()).toHaveLength(0);
  });

  it("pemanggilan awal gagal: 502 dan kuota dikembalikan", async () => {
    generateContentStream.mockRejectedValue(new Error("503 high demand"));
    const res = await streamGemini([], quota, 100);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "ai_failed" });
    expect(refunds()).toHaveLength(1);
  });

  it("stream putus di tengah: error, onDone tidak dipanggil, kuota dikembalikan", async () => {
    generateContentStream.mockResolvedValue(
      chunks(["Sebagian"], new Error("503 high demand")),
    );
    const onDone = vi.fn();
    const res = await streamGemini([], quota, 100, onDone);
    await expect(res.text()).rejects.toThrow("503");
    expect(onDone).not.toHaveBeenCalled();
    expect(refunds()).toHaveLength(1);
  });

  it("gagal di onDone setelah jawaban lengkap tidak mengembalikan kuota", async () => {
    generateContentStream.mockResolvedValue(chunks(["Lengkap"]));
    const onDone = vi.fn().mockRejectedValue(new Error("db"));
    const res = await streamGemini([], quota, 100, onDone);
    await expect(res.text()).rejects.toThrow("db");
    expect(refunds()).toHaveLength(0);
  });

  it("refund yang gagal hanya dicatat, respons tetap 502", async () => {
    generateContentStream.mockRejectedValue(new Error("boom"));
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    const res = await streamGemini([], quota, 100);
    expect(res.status).toBe(502);
  });
});
