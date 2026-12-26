import type { Bill, Courier, Dims } from './types'

export const SURFACE: Courier = { mode: 'surface', divisor: 5000, slab: 500, firstSlab: 45, nextSlab: 35 }
export const AIR: Courier = { mode: 'air', divisor: 4000, slab: 500, firstSlab: 62, nextSlab: 54 }

/** L × W × H in cm ÷ divisor gives kg; the same thing in mm gives grams directly. */
export const volumetric = (o: Dims, c: Courier) => (o.l * o.w * o.h) / c.divisor

export const slabUp = (g: number, c: Courier) => Math.max(1, Math.ceil(g / c.slab - 1e-9)) * c.slab

export const price = (billed: number, c: Courier) =>
  c.firstSlab + Math.max(0, Math.round(billed / c.slab) - 1) * c.nextSlab

export function bill(outer: Dims, actual: number, c: Courier): Bill {
  const vol = volumetric(outer, c)
  const billed = slabUp(Math.max(vol, actual), c)
  return { actual, volumetric: vol, billed, cost: price(billed, c), basis: vol > actual ? 'size' : 'weight' }
}

/** Tallest outside height that still costs the same as `billed`. */
export const ceilingFor = (billed: number, o: Dims, c: Courier) => (billed * c.divisor) / (o.l * o.w)
