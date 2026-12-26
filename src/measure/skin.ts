import type { Skin } from '../engine/types'
import type { Found, Pt } from './measure'
import { toPhoto } from './read'

/** Lifts each flat side of the thing off the photo and lays it straight, ready to wrap around the 3D one. */

/** The 3×3 map from the unit square to four photo points. */
function lay([a, b, c, d]: [Pt, Pt, Pt, Pt]) {
  const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1], dx1 = b[0] - c[0], dy1 = b[1] - c[1], dx2 = d[0] - c[0], dy2 = d[1] - c[1]
  const den = dx1 * dy2 - dx2 * dy1 || 1e-9, g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den
  return (u: number, v: number): Pt => { const w = g * u + h * v + 1; return [((b[0] - a[0] + g * b[0]) * u + (d[0] - a[0] + h * d[0]) * v + a[0]) / w, ((b[1] - a[1] + g * b[1]) * u + (d[1] - a[1] + h * d[1]) * v + a[1]) / w] }
}

const facing = (q: Pt[]) => q.reduce((s, [x, y], i) => { const n = q[(i + 1) % 4]!; return s + x * n[1] - n[0] * y }, 0) / 2

function flat(img: ImageData, quad: [Pt, Pt, Pt, Pt], aspect: number): string {
  const W = aspect >= 1 ? 384 : Math.round(384 * aspect), H = Math.max(24, aspect >= 1 ? Math.round(384 / aspect) : 384)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!, out = g.createImageData(W, H), at = lay(quad), { data, width, height } = img
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // A hair inside the edge, so the table does not peek in around the rim.
    const [px, py] = at(0.012 + (0.976 * (x + 0.5)) / W, 0.012 + (0.976 * (y + 0.5)) / H)
    const fx = Math.min(width - 1.001, Math.max(0, px - 0.5)), fy = Math.min(height - 1.001, Math.max(0, py - 0.5)), x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, i = (y0 * width + x0) * 4, o = (y * W + x) * 4
    for (let k = 0; k < 3; k++) out.data[o + k] = (data[i + k]! * (1 - u) + data[i + 4 + k]! * u) * (1 - v) + (data[i + width * 4 + k]! * (1 - u) + data[i + width * 4 + 4 + k]! * u) * v
    out.data[o + 3] = 255
  }
  g.putImageData(out, 0, 0)
  return c.toDataURL('image/jpeg', 0.86)
}

const average = (img: ImageData, q: Pt[]) => {
  const at = lay(q as [Pt, Pt, Pt, Pt]), sum = [0, 0, 0]
  for (let i = 0; i < 144; i++) { const [x, y] = at(0.2 + 0.6 * ((i % 12) / 11), 0.2 + 0.6 * (Math.floor(i / 12) / 11)), o = (Math.min(img.height - 1, Math.max(0, y | 0)) * img.width + Math.min(img.width - 1, Math.max(0, x | 0))) * 4; for (let k = 0; k < 3; k++) sum[k]! += img.data[o + k]! / 144 }
  return `#${sum.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
}

export function skin(photo: HTMLCanvasElement, f: Found, round: boolean): Skin {
  const { width: w, height: h } = photo, img = photo.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h)
  const T = f.top.map((p) => toPhoto(p, w, h)), F = f.foot.map((p) => toPhoto(p, w, h)), { l, w: d, h: up } = f.size
  // Each side as it looks from outside: top left, top right, bottom right, bottom left.
  const side = (i: number): [Pt, Pt, Pt, Pt] => { const n = (i + 1) % 4; return [T[n]!, T[i]!, F[i]!, F[n]!] }
  const tall = Math.max(...F.map((p) => p[1])) - Math.min(...T.map((p) => p[1]))
  const best = (a: number, b: number) => { const q = [side(a), side(b)].sort((x, y) => facing(y) - facing(x))[0]!; return facing(q) > tall * tall * 0.02 ? q : null }
  const front = best(2, 0), end = best(1, 3), top = T as [Pt, Pt, Pt, Pt]
  if (round) {
    const see = [front, end].filter((q) => q !== null).sort((a, b) => facing(b) - facing(a))[0]
    return { tint: average(img, see ?? top) }
  }
  return { tint: average(img, front ?? end ?? top), top: flat(img, top, l / d), ...(front ? { front: flat(img, front, l / up) } : {}), ...(end ? { side: flat(img, end, d / up) } : {}) }
}
