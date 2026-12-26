import type { Seen } from '../shared/wire.js'
import { type Found, type Marks, measureRound, type Pt, REAL } from './measure.js'
import { type Pixels, snap, wholeNote } from './snap.js'

/** From the model's 0..1000 points to the solver's: measured from the centre, longer side = 1. */
export const toLens = ([x, y]: readonly [number, number], w: number, h: number): Pt => { const s = Math.max(w, h); return [((x / 1000 - 0.5) * w) / s, ((y / 1000 - 0.5) * h) / s] }
export const toPhoto = ([x, y]: Pt, w: number, h: number): Pt => { const s = Math.max(w, h); return [x * s + w / 2, y * s + h / 2] }

/** Part of the note is outside the picture, so it cannot be used as a ruler. */
export const noteCut = (s: Seen) => !!s.refCut || s.refCorners.some(([x, y]) => x < 7 || y < 7 || x > 993 || y > 993)

/** The part of the photo worth a closer look: the thing, the note, and some room around them. In pixels. */
export function closer(s: Seen, w: number, h: number): [number, number, number, number] | null {
  const [a, b, c, d] = s.outline, xs = [a, c, ...s.refCorners.map((p) => p[0])], ys = [b, d, ...s.refCorners.map((p) => p[1])]
  const x0 = Math.min(...xs) / 1000 * w, x1 = Math.max(...xs) / 1000 * w, y0 = Math.min(...ys) / 1000 * h, y1 = Math.max(...ys) / 1000 * h, m = Math.max(x1 - x0, y1 - y0) * 0.2
  const x = Math.max(0, Math.round(x0 - m)), y = Math.max(0, Math.round(y0 - m)), cw = Math.min(w, Math.round(x1 + m)) - x, ch = Math.min(h, Math.round(y1 + m)) - y
  return cw > 40 && ch > 40 ? [x, y, cw, ch] : null
}

/** Marks found in a cut-out of the photo (x, y, width, height in pixels), put back on the whole photo. */
export const zoomOut = (s: Seen, [cx, cy, cw, ch]: readonly [number, number, number, number], w: number, h: number): Seen => {
  const back = ([x, y]: [number, number]): [number, number] => [((cx + (x / 1000) * cw) / w) * 1000, ((cy + (y / 1000) * ch) / h) * 1000]
  const [a, b, c, d] = s.outline, [x0, y0] = back([a, b]), [x1, y1] = back([c, d])
  return { ...s, refCorners: s.refCorners.map(back), top: s.top.map(back), foot: s.foot.map((p) => p && back(p)), outline: [x0, y0, x1, y1], body: [back([s.body[0], 0])[0], back([s.body[1], 0])[0]] }
}
