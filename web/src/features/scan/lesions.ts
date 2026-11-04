// Perkiraan bercak dari warna piksel, dibatasi ke area daun dan area heatmap CAM.
// Ini aturan citra biasa, bukan model: hasilnya selalu ditampilkan sebagai "perkiraan".

/** mask[side*side]: 1 = piksel yang dihitung sebagai bercak. */
export type Lesions = {
  mask: Uint8Array;
  side: number;
  count: number;
  severity: number;
};

const LEAK = 0.3; // bercak dibuang bila >= 30% tepinya menyambung ke latar berwarna sama
const CAM_GATE = 0.15; // di bawah ini dianggap bukan area yang dilihat model (latar, tanah)
const LEAF_WINDOW_FRACTION = 0.1; // piksel dianggap di dalam daun bila >= 10% tetangganya hijau

/** 1 = jaringan hidup (hijau, kuning-hijau), 2 = warna bercak (coklat/jingga), 0 = lainnya. */
function classify(r: number, g: number, b: number): 0 | 1 | 2 {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const v = max / 255;
  if (v < 0.22 || v > 0.95) return 0; // bayangan di sela daun bukan bercak
  const s = (max - min) / max;
  let h = 0;
  if (max !== min) {
    if (max === r) h = (60 * ((g - b) / (max - min)) + 360) % 360;
    else if (max === g) h = 60 * ((b - r) / (max - min)) + 120;
    else h = 60 * ((r - g) / (max - min)) + 240;
  }
  // Kuning-hijau (batang, daun menguning) dianggap jaringan hidup; bercak = coklat/jingga jenuh.
  // Warna pucat (tan, abu-abu) tidak dihitung: tidak bisa dibedakan dari meja atau kertas di latar.
  if (s > 0.2 && h >= 48 && h <= 170) return 1;
  if (s > 0.3 && h >= 8 && h < 48) return 2;
  return 0;
}

function camAt(cam: ArrayLike<number>, camSide: number, x: number, y: number) {
  // Bilinear, koordinat 0..1 di tengah sel.
  const fx = Math.min(Math.max(x * camSide - 0.5, 0), camSide - 1);
  const fy = Math.min(Math.max(y * camSide - 0.5, 0), camSide - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(x0 + 1, camSide - 1);
  const y1 = Math.min(y0 + 1, camSide - 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const top = cam[y0 * camSide + x0] * (1 - tx) + cam[y0 * camSide + x1] * tx;
  const bottom =
    cam[y1 * camSide + x0] * (1 - tx) + cam[y1 * camSide + x1] * tx;
  return top * (1 - ty) + bottom * ty;
}

export function findLesions(
  rgba: Uint8ClampedArray,
  side: number,
  cam: ArrayLike<number>,
  camSide: number,
): Lesions {
  const n = side * side;
  const kind = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    kind[i] = classify(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);

  // Integral image piksel hijau, untuk "di dalam daun" = cukup banyak hijau di sekitarnya.
  const integral = new Uint32Array((side + 1) * (side + 1));
  for (let y = 0; y < side; y++)
    for (let x = 0, row = 0; x < side; x++) {
      row += kind[y * side + x] === 1 ? 1 : 0;
      integral[(y + 1) * (side + 1) + x + 1] =
        integral[y * (side + 1) + x + 1] + row;
    }
  // Jendela lebar (1/4 sisi foto) supaya tengah bercak besar tetap dihitung sebagai bagian daun.
  const r = Math.max(2, Math.round(side / 8));
  const inLeaf = (x: number, y: number) => {
    const x0 = Math.max(0, x - r);
    const y0 = Math.max(0, y - r);
    const x1 = Math.min(side, x + r + 1);
    const y1 = Math.min(side, y + r + 1);
    const w = side + 1;
    const green =
      integral[y1 * w + x1] -
      integral[y0 * w + x1] -
      integral[y1 * w + x0] +
      integral[y0 * w + x0];
    return green >= LEAF_WINDOW_FRACTION * (x1 - x0) * (y1 - y0);
  };

  const leaf = new Uint8Array(n);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) leaf[y * side + x] = inLeaf(x, y) ? 1 : 0;

  const lesion = new Uint8Array(n);
  let greenPx = 0;
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const i = y * side + x;
      if (kind[i] === 0 || !leaf[i]) continue;
      if (kind[i] === 1) greenPx++;
      else if (
        camAt(cam, camSide, (x + 0.5) / side, (y + 0.5) / side) >= CAM_GATE
      ) {
        lesion[i] = 1;
      }
    }

  // Komponen terhubung (4 tetangga); yang terlalu kecil dianggap noise.
  const minArea = Math.max(6, Math.round(n * 0.0005));
  const seen = new Uint8Array(n);
  const mask = new Uint8Array(n);
  const stack: number[] = [];
  let count = 0;
  let lesionPx = 0;
  for (let start = 0; start < n; start++) {
    if (!lesion[start] || seen[start]) continue;
    const pixels: number[] = [];
    // Tepi yang menyambung ke warna sama di luar daun. Banyak = latar (tanah); sedikit = bayangan kecil.
    let edge = 0;
    let leak = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % side;
      pixels.push(i);
      for (const j of [
        x > 0 ? i - 1 : -1,
        x < side - 1 ? i + 1 : -1,
        i - side,
        i + side,
      ])
        if (j < 0 || j >= n) continue;
        else if (!lesion[j]) {
          edge++;
          if (kind[j] === 2 && !leaf[j]) leak++;
        } else if (!seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
    }
    if (pixels.length >= minArea && leak < LEAK * edge) {
      count++;
      lesionPx += pixels.length;
      for (const i of pixels) mask[i] = 1;
    }
  }
  return {
    mask,
    side,
    count,
    severity: lesionPx + greenPx ? lesionPx / (lesionPx + greenPx) : 0,
  };
}
