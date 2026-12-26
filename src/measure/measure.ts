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
