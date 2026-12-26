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

/** `sure` only when the photo's own edges, the shape of the note and the shape of the box all agree. */
export interface Reading { found: Found; marks: Marks; sure: boolean; /** To pick between two readings: higher is better. */ trust: number }
const HELD = 0.88, TIGHT = 2.2, TIGHT_ROUND = 1.5
export const better = (a: Reading | null, b: Reading | null) => (!a ? b : !b ? a : a.sure !== b.sure ? (a.sure ? a : b) : b.trust > a.trust ? b : a)

/** Null when there is nothing in the photo to take a scale from. */
export function read(seen: Seen, img: Pixels): Reading | null {
  const { width: w, height: h } = img
  if (seen.ref === 'none' || seen.refCorners.length !== 4) return null
  const at = (p: readonly [number, number]) => toLens(p, w, h), ref = seen.refCorners.map(at), real = REAL[seen.ref]
  if (seen.shape === 'box' && seen.top.length === 4) {
    const marks: Marks = { ref, real, top: seen.top.map(at), foot: seen.foot.map((p) => p && at(p)) }, best = snap(img, marks, at([0, seen.outline[3]])[1])
    if (!best.found) return null
    const whole = wholeNote(img, best.marks.ref)
    return { found: best.found, marks: best.marks, sure: whole && best.held > HELD && best.found.off < TIGHT, trust: best.held - best.found.off * 0.05 + (whole ? 0.5 : 0) }
  }
  const [x0, y0, x1, y1] = seen.outline, [b0, b1] = seen.body, a = at([b0, y0]), b = at([b1, y1])
  // A handle makes it longer one way. How much longer shows in the photo.
  const found = measureRound(ref, real, [a[0], a[1], b[0], b[1]], (x1 - x0) / Math.max(1, b1 - b0), b0 - x0 > x1 - b1 ? -1 : 1)
  const whole = wholeNote(img, ref)
  return found && { found, sure: whole && found.off < TIGHT_ROUND, trust: 0.9 - found.off * 0.05 + (whole ? 0.5 : 0), marks: { ref, real, top: found.top, foot: found.foot.map((p) => (p[1] === Math.min(...found.foot.map((q) => q[1])) ? null : p)) } }
}
