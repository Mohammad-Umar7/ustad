/**
 * How big is it? From one photo with a ₹500 note lying next to the thing.
 *
 * The vision model only points at corners. The size comes from geometry: every ₹500 note is
 * 150 × 66 mm, so its four corners tell us where the camera was, and then we look for the one
 * upright box on the same table whose corners land where the photo shows them.
 */
export type Pt = [number, number]
/** Points are fractions of the photo's longer side, measured from the photo's centre. x right, y down. */
export interface Marks {
  /** The note's four corners, in order around it. */
  ref: Pt[]
  /** Real size of the note, long side first, in mm. */
  real: readonly [number, number]
  /** The four top corners, in order around the lid. Null when a mark is not to be trusted. */
  top: (Pt | null)[]
  /** Where each of those corners meets the table. Null when the thing itself hides it. */
  foot: (Pt | null)[]
}
export interface Size { l: number; w: number; h: number }
export interface Found { size: Size; /** All eight corners, for drawing. */ top: Pt[]; foot: Pt[]; /** How far the drawn box is from the marks, in thousandths of the photo. */ off: number; focal: number; p: number[] }

export const REAL = { 500: [150, 66], card: [85.6, 53.98], a4: [297, 210] } as const
const sheet = ([l, w]: readonly [number, number]): Pt[] => [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]]
/** A phone's main camera is close to a 26 mm lens. People do zoom, so this is a hint, not a rule. */
const FOCAL = 0.75, FOCAL_SPREAD = 0.45
/** How well a fingertip or a model places a corner, as a fraction of the photo. */
const BLUR = 0.004

type V = number[]
const area = (p: readonly Pt[]) => p.reduce((s, [x, y], i) => { const n = p[(i + 1) % p.length]!; return s + x * n[1] - n[0] * y }, 0)

/** p: 0 log focal, 1-3 camera angles, 4-6 where the note is, 7-8 where the box is, 9 its turn, 10-12 log sizes. */
const eye = (p: V) => {
  const f = Math.exp(p[0]!), [ca, sa, cb, sb, cc, sc] = [Math.cos(p[1]!), Math.sin(p[1]!), Math.cos(p[2]!), Math.sin(p[2]!), Math.cos(p[3]!), Math.sin(p[3]!)] as [number, number, number, number, number, number]
  // Table: x, y on it (y towards the viewer) and z up. Spin on the table, tip the camera down, roll it.
  return (x: number, y: number, z: number): Pt => {
    const x1 = cc * x - sc * y, y1 = sc * x + cc * y
    const up = ca * y1 - sa * z, far = -sa * y1 - ca * z
    const x2 = cb * x1 - sb * up, y2 = sb * x1 + cb * up
    const d = Math.max(20, far + p[6]!)
    return [(f * (x2 + p[4]!)) / d, (f * (y2 + p[5]!)) / d]
  }
}
const corners = (p: V): [number, number][] => {
  const c = Math.cos(p[9]!), s = Math.sin(p[9]!), l = Math.exp(p[10]!) / 2, w = Math.exp(p[11]!) / 2
  return ([[-l, -w], [l, -w], [l, w], [-l, w]] as const).map(([a, b]) => [p[7]! + c * a - s * b, p[8]! + s * a + c * b])
}

/** Damped least squares with a numeric slope. Small enough to run on every drag. */
function settle(p0: V, errs: (p: V) => V, free: number[], rounds: number): { p: V; cost: number } {
  let p = p0.slice(), r = errs(p), cost = r.reduce((s, v) => s + v * v, 0), damp = 1e-2
  for (let k = 0; k < rounds; k++) {
    const J = free.map((i) => { const q = p.slice(), e = 1e-5 * Math.max(1, Math.abs(p[i]!)); q[i]! += e; return errs(q).map((v, j) => (v - r[j]!) / e) })
    const n = free.length
    let better = false
    for (let t = 0; t < 6 && !better; t++) {
      const A = J.map((a, i) => { const row = J.map((b) => a.reduce((s, v, j) => s + v * b[j]!, 0)); row[i]! += damp * (row[i]! + 1e-9); row.push(-a.reduce((s, v, j) => s + v * r[j]!, 0)); return row })
      for (let i = 0; i < n; i++) {
        let best = i
        for (let j = i + 1; j < n; j++) if (Math.abs(A[j]![i]!) > Math.abs(A[best]![i]!)) best = j
        ;[A[i], A[best]] = [A[best]!, A[i]!]
        const d = A[i]![i]! || 1e-12
        for (let j = 0; j < n; j++) if (j !== i) { const m = A[j]![i]! / d; for (let c = i; c <= n; c++) A[j]![c]! -= m * A[i]![c]! }
      }
      const q = p.slice(); free.forEach((i, a) => { q[i]! += A[a]![n]! / (A[a]![a]! || 1e-12) })
      const r2 = errs(q), c2 = r2.reduce((s, v) => s + v * v, 0)
      if (Number.isFinite(c2) && c2 < cost) { better = true; const done = cost - c2 < 1e-9 * cost; p = q; r = r2; cost = c2; damp = Math.max(1e-7, damp / 5); if (done) return { p, cost } } else damp *= 6
    }
    if (!better) break
  }
  return { p, cost }
}
