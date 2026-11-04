import { INPUT_SIZE } from "./inference";

const PHOTO_SIZE = 512; // ukuran foto yang ditampilkan dan nanti disimpan (Docs/PRD.md §6)

export type PreparedImage = { pixels: Uint8ClampedArray; photoUrl: string };

function draw(bitmap: ImageBitmap, size: number): HTMLCanvasElement {
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  );
  return canvas;
}

/** Crop persegi dari tengah foto: piksel 224 untuk model dan JPEG 512 untuk ditampilkan. */
// shortcut: crop tengah otomatis; crop manual oleh pengguna (F1) menyusul bila foto lapangan sering meleset.
export async function prepareImage(file: Blob): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const small = draw(bitmap, INPUT_SIZE);
    const pixels = small
      .getContext("2d")!
      .getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data;
    const photoUrl = draw(bitmap, PHOTO_SIZE).toDataURL("image/jpeg", 0.85);
    return { pixels, photoUrl };
  } finally {
    bitmap.close();
  }
}
