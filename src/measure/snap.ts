import { type Found, type Marks, measure, type Pt } from './measure.js'

/**
 * The vision model puts corners within a finger's width of the truth. The photo itself knows better:
 * walk along each edge, look a little to both sides for where the picture really changes, draw the
 * best straight line through those spots, and put the corners where the lines cross.
 */
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
type Line = [a: number, b: number, c: number] // ax + by = c, with a² + b² = 1

const cross = ([a, b, c]: Line, [d, e, f]: Line): Pt | null => { const n = a * e - b * d; return Math.abs(n) < 0.12 ? null : [(c * e - b * f) / n, (a * f - c * d) / n] }

function edge(img: Pixels, p: Pt, q: Pt, reach: number): { line: Line; held: number } | null {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 12) return null
  const ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len, nx = -uy, ny = ux, { data, width, height } = img, spots: [number, number, number][] = []
  const at = (x: number, y: number, k: number) => {
    const fx = Math.min(width - 1.001, Math.max(0, x)), fy = Math.min(height - 1.001, Math.max(0, y)), x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, i = (y0 * width + x0) * 4 + k, r = width * 4
    return (data[i]! * (1 - u) + data[i + 4]! * u) * (1 - v) + (data[i + r]! * (1 - u) + data[i + r + 4]! * u) * v
  }
  const n = Math.min(48, Math.max(10, Math.round(len / 5))), R = Math.round(reach)
  for (let i = 0; i < n; i++) {
    const s = len * (0.1 + (0.8 * i) / (n - 1)), x = p[0] + ux * s, y = p[1] + uy * s
    const g: number[] = []
    for (let d = -R; d <= R; d++) {
      let sum = 0
      // Three samples along the edge keep print and paper grain from counting as an edge.
      for (let k = 0; k < 3; k++) { let a = 0; for (const t of [-1.5, 0, 1.5]) a += at(x + nx * (d + 1.2) + ux * t, y + ny * (d + 1.2) + uy * t, k) - at(x + nx * (d - 1.2) + ux * t, y + ny * (d - 1.2) + uy * t, k); sum += Math.abs(a) }
      g.push(sum * Math.exp(-0.5 * (d / (R * 0.6)) ** 2))
    }
    let m = 0; g.forEach((v, j) => { if (v > g[m]!) m = j })
    if (g[m]! < 36) continue
    const l = g[m - 1] ?? 0, r = g[m + 1] ?? 0, sub = (r - l) / (2 * (2 * g[m]! - l - r) || 1), d = m - R + Math.max(-0.5, Math.min(0.5, sub))
    spots.push([x + nx * d, y + ny * d, g[m]!])
  }
  if (spots.length < n * 0.5) return null
  // The line most spots agree on, then the best fit through those.
  let keep: typeof spots = []
  for (let i = 0; i < spots.length; i++) for (let j = i + Math.max(2, spots.length >> 2); j < spots.length; j++) {
    const [x1, y1] = spots[i]!, [x2, y2] = spots[j]!, l = Math.hypot(x2 - x1, y2 - y1); if (l < 4) continue
    const a = -(y2 - y1) / l, b = (x2 - x1) / l; if (Math.abs(a * nx + b * ny) < 0.96) continue
    const near = spots.filter(([x, y]) => Math.abs(a * (x - x1) + b * (y - y1)) < 1.4); if (near.length > keep.length) keep = near
  }
  if (keep.length < Math.max(5, n * 0.4)) return null
  const W = keep.reduce((s, k) => s + k[2], 0), mx = keep.reduce((s, k) => s + k[0] * k[2], 0) / W, my = keep.reduce((s, k) => s + k[1] * k[2], 0) / W
  let xx = 0, xy = 0, yy = 0; for (const [x, y, w] of keep) { xx += w * (x - mx) ** 2; xy += w * (x - mx) * (y - my); yy += w * (y - my) ** 2 }
  const th = 0.5 * Math.atan2(2 * xy, xx - yy), a = -Math.sin(th), b = Math.cos(th)
  return { line: [a, b, a * mx + b * my], held: keep.length / n }
}

function pull(img: Pixels, m: Marks, reach: number): Marks {
  const S = Math.max(img.width, img.height), px = (p: Pt): Pt => [p[0] * S + img.width / 2, p[1] * S + img.height / 2], back = (p: Pt): Pt => [(p[0] - img.width / 2) / S, (p[1] - img.height / 2) / S]
  const line = (a?: Pt | null, b?: Pt | null) => (a && b ? edge(img, px(a), px(b), reach)?.line ?? null : null)
  const meet = (old: Pt, ...ls: (Line | null)[]): Pt => {
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) { const a = ls[i], b = ls[j]; if (!a || !b) continue; const c = cross(a, b), o = px(old); if (c && Math.hypot(c[0] - o[0], c[1] - o[1]) < reach * 1.8) return back(c) }
    return old
  }
  const ring = (ps: (Pt | null)[]) => ps.map((p, i) => line(p, ps[(i + 1) % 4]))
  const R = ring(m.ref), T = ring(m.top), F = ring(m.foot), V = m.top.map((p, i) => line(p, m.foot[i]))
  return {
    ...m, ref: m.ref.map((p, i) => meet(p, R[(i + 3) % 4]!, R[i]!)),
    top: m.top.map((p, i) => p && meet(p, T[(i + 3) % 4]!, T[i]!)),
    foot: m.foot.map((p, i) => p && meet(p, F[(i + 3) % 4]!, F[i]!, V[i]!)),
  }
}

/** How much of a drawn outline lies on something you can really see, 0 to 1. */
function seen(img: Pixels, lines: [Pt, Pt][]) {
  const S = Math.max(img.width, img.height), px = (p: Pt): Pt => [p[0] * S + img.width / 2, p[1] * S + img.height / 2]
  return lines.reduce((s, [a, b]) => s + (edge(img, px(a), px(b), Math.max(3, S * 0.0035))?.held ?? 0), 0) / lines.length
}
const loop = (r: Pt[]) => r.map((p, i): [Pt, Pt] => [p, r[(i + 1) % 4]!])
/** Every edge of the found box that faces the camera, and the note. */
const wire = (f: Found, ref: Pt[]): [Pt, Pt][] => {
  const back = f.foot.reduce((m, p, i) => (p[1] < f.foot[m]![1] ? i : m), 0)
  return [...loop(ref), ...loop(f.top), ...loop(f.foot).filter((_, i) => i !== back && (i + 1) % 4 !== back), ...f.foot.flatMap((p, i): [Pt, Pt][] => (i === back ? [] : [[p, f.top[i]!]]))]
}
