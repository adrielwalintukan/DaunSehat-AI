/** Lookup table 256 warna dari token --heat-0..3, supaya tema (termasuk gelap di M7) cukup mengganti token. */
export function heatLut(el: Element): Uint8ClampedArray {
  const style = getComputedStyle(el);
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 1;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, 256, 0);
  [0, 1, 2, 3].forEach((i) =>
    gradient.addColorStop(i / 3, style.getPropertyValue(`--heat-${i}`).trim()),
  );
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data;
}

/** Gambar peta CAM [side x side] ke canvas berukuran sama; CSS yang memperbesarnya dengan interpolasi halus. */
export function paintCam(
  canvas: HTMLCanvasElement,
  map: Float32Array,
  side: number,
  lut: Uint8ClampedArray,
) {
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(side, side);
  for (let i = 0; i < map.length; i++) {
    // Pangkat < 1: aktivasi sedang ikut terlihat, bukan hanya satu titik terpanas.
    const o = Math.round(map[i] ** 0.7 * 255) * 4;
    img.data.set(lut.subarray(o, o + 4), i * 4);
  }
  ctx.putImageData(img, 0, 0);
}
