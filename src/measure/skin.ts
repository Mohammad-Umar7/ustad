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
