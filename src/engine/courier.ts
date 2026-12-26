import type { Bill, Courier, Dims } from './types'

export const SURFACE: Courier = { mode: 'surface', divisor: 5000, slab: 500, firstSlab: 45, nextSlab: 35 }
export const AIR: Courier = { mode: 'air', divisor: 4000, slab: 500, firstSlab: 62, nextSlab: 54 }
