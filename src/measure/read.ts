import type { Seen } from '../shared/wire.js'
import { type Found, type Marks, measureRound, type Pt, REAL } from './measure.js'
import { type Pixels, snap, wholeNote } from './snap.js'

/** From the model's 0..1000 points to the solver's: measured from the centre, longer side = 1. */
export const toLens = ([x, y]: readonly [number, number], w: number, h: number): Pt => { const s = Math.max(w, h); return [((x / 1000 - 0.5) * w) / s, ((y / 1000 - 0.5) * h) / s] }
export const toPhoto = ([x, y]: Pt, w: number, h: number): Pt => { const s = Math.max(w, h); return [x * s + w / 2, y * s + h / 2] }
