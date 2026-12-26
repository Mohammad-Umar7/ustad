import type { Bill, Courier, Dims } from './types'

export const SURFACE: Courier = { mode: 'surface', divisor: 5000, slab: 500, firstSlab: 45, nextSlab: 35 }
export const AIR: Courier = { mode: 'air', divisor: 4000, slab: 500, firstSlab: 62, nextSlab: 54 }

/** L × W × H in cm ÷ divisor gives kg; the same thing in mm gives grams directly. */
export const volumetric = (o: Dims, c: Courier) => (o.l * o.w * o.h) / c.divisor

export const slabUp = (g: number, c: Courier) => Math.max(1, Math.ceil(g / c.slab - 1e-9)) * c.slab
