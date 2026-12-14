import { isValidGrid, type Grid } from "../../lib/grid";

import { CATALOG } from "../scan/catalog";
import { parseContext, type ScanContext } from "../insight/request";

/** Sama dengan aturan bisnis PRD §6: di bawah 50% selalu "Tidak yakin". */
const MIN_CONFIDENCE = 0.5;
const MAX_PHOTO_BYTES = 300_000;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MODEL_VERSION = /^[\w.@-]{1,80}$/;

export type SaveScan = {
  id: string;
  photo: Uint8Array;
  context: ScanContext;
  classKey: string;
  confidence: number;
  modelVersion: string;
  fieldId: string | null;
  capturedAt: string;
  grid: Grid | null;
};

export const isUuid = (s: unknown): s is string =>
  typeof s === "string" && UUID.test(s);

/** JPEG asli (magic bytes FF D8 FF), bukan hanya label MIME dari klien. */
export function isJpeg(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  );
}

function json(v: FormDataEntryValue | null): unknown {
  if (typeof v !== "string" || v.length > 2000) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

/**
 * Isi multipart POST /api/scans (Docs/architecture.md §5). Semua dari klien tidak dipercaya:
 * class_key dan keyakinan dihitung ulang dari top3, status "Tidak yakin" ditegakkan lagi di sini.
 */
export async function parseSaveScan(
  form: FormData,
  now = Date.now(),
): Promise<SaveScan | null> {
  const id = form.get("id");
  if (!isUuid(id)) return null;

  const file = form.get("photo");
  if (!(file instanceof Blob) || file.size < 3 || file.size > MAX_PHOTO_BYTES)
    return null;
  const photo = new Uint8Array(await file.arrayBuffer());
  if (!isJpeg(photo)) return null;

  const result = json(form.get("result")) as {
    modelVersion?: unknown;
  } | null;
  const parsed = parseContext(result);
  if (!parsed || !result) return null;
  const sorted = [...parsed.top3].sort((a, b) => b.prob - a.prob);
  const top = sorted[0];
  const context: ScanContext = {
    top3: sorted,
    unsure: parsed.unsure || top.prob < MIN_CONFIDENCE,
  };
  const modelVersion = result.modelVersion;
  if (typeof modelVersion !== "string" || !MODEL_VERSION.test(modelVersion))
    return null;

  const fieldRaw = form.get("fieldId");
  const fieldId = fieldRaw === null || fieldRaw === "" ? null : fieldRaw;
  if (fieldId !== null && !isUuid(fieldId)) return null;

  const capturedRaw = form.get("capturedAt");
  const captured =
    typeof capturedRaw === "string" ? Date.parse(capturedRaw) : NaN;
  // Scan offline bisa tersinkron berhari-hari kemudian, tetapi tidak dari masa depan.
  if (!Number.isFinite(captured) || captured > now + 5 * 60_000) return null;
  if (captured < now - 365 * 24 * 3600_000) return null;

  const share = form.get("shareToMap");
  if (share !== "true" && share !== "false" && share !== null) return null;
  let grid: Grid | null = null;
  if (share === "true") {
    const g = json(form.get("grid")) as { lat?: unknown; lng?: unknown } | null;
    if (!g || !isValidGrid({ lat: g.lat, lng: g.lng })) return null;
    grid = { lat: g.lat as number, lng: g.lng as number };
  }

  return {
    id: id.toLowerCase(),
    photo,
    context,
    classKey: CATALOG[top.classId].key,
    confidence: top.prob,
    modelVersion,
    fieldId: fieldId === null ? null : fieldId.toLowerCase(),
    capturedAt: new Date(captured).toISOString(),
    grid,
  };
}
