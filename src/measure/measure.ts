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
