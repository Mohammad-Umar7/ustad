/** Everything in the engine is millimetres, grams and rupees. Never centimetres, never kilos. */

export interface Dims { l: number; w: number; h: number }

export type Look = 'candle' | 'sachet' | 'soap' | 'jar' | 'mug' | 'book' | 'plain' | 'photo' | 'round'

/** Pictures of the top and two sides as data URLs, and an average colour for the rest. */
export interface Skin { top?: string; front?: string; side?: string; tint: string }

export interface Product {
  id: string
  name: string
  /** Bare size, before any wrapping. */
  size: Dims
  weight: number
  /** Bubble wrap on every side. */
  pad: number
  /** Has to stay the right way up. */
  upright: boolean
  /** Nothing may sit on top of it. */
  noStack: boolean
  look: Look
  /** Its own surfaces, lifted off a photo. */
  skin?: Skin
  /** Small enough to be offered as a freebie. */
  freebie?: boolean
}

export interface Carton {
  id: string
  name: string
  /** Outside size, the way a tape measure and a courier see it. */
  outer: Dims
  /** Board thickness. */
  wall: number
  tare: number
  /** Can it be cut down to a lower height? */
  cuttable: boolean
}

export interface Courier {
  mode: 'surface' | 'air'
  /** cm³ per kg. */
  divisor: number
  slab: number
  firstSlab: number
  nextSlab: number
}

export interface OrderLine { productId: string; qty: number }

/** Which product axis ends up along the carton's length, width and height. */
export type Turn = readonly [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2]

export interface Placement {
  uid: string
  productId: string
  /** Corner of the wrapped item, from the carton's inside corner. x: length, y: width, z: up. */
  x: number; y: number; z: number
  /** Wrapped size as placed. */
  dx: number; dy: number; dz: number
  turn: Turn
  pad: number
}

export interface Bill {
  actual: number
  volumetric: number
  billed: number
  cost: number
  basis: 'size' | 'weight'
}

export interface Plan {
  cartonId: string
  placements: Placement[]
  /** Outside size after cutting (or the carton's own size if it is not cut). */
  outer: Dims
  inner: Dims
  /** New outside height, or null when the carton is used as it is. */
  cutTo: number | null
  /** Lowest outside height these items could ever need. */
  minOuterH: number
  bill: Bill
  /** Empty space inside, in ml. */
  air: number
}

export type NoFit =
  | { kind: 'too-big'; productId: string; short: number }
  | { kind: 'volume'; need: number; have: number }
  | { kind: 'no-room'; short: number | null }

export interface Verdict { cartonId: string; plan: Plan | null; uncut: Plan | null; why: NoFit | null }

export interface Solution {
  best: Plan | null
  /** The cheapest carton used exactly as it comes, with no cutting. */
  before: Plan | null
  verdicts: Verdict[]
  tried: number
}
