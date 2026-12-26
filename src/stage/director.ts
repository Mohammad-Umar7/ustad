import gsap from 'gsap'
import type { Collision } from '../engine/analyse'
import { slabUp, volumetric, price } from '../engine/courier'
import type { Carton, Courier, Dims, Placement, Plan, Product } from '../engine/types'
import type { CartonRig } from './carton'
import * as THREE from 'three'
import { boxPts, frame, rulerPts } from './frame'
import { Good } from './goods'
import { U } from './materials'
import { foley } from './sound'
import { turnNo } from './turn'
import type { Stage } from './stage'
import type { Band } from './table'

export type StepId = 'carton' | 'item' | 'clash' | 'look' | 'cut' | 'close' | 'label'
export interface Step { id: StepId; at: number; end: number; uid?: string; productId?: string; /** Tipped off its base, or just turned round on it. */ way?: 'edge' | 'across' }
export interface Act {
  plan: Plan
  carton: Carton
  products: Product[]
  courier: Courier
  /** The extra item that did not fit the parcel already on the table. */
  clash?: { product: Product; hit: Collision; text: string } | undefined
  /** The extra item is turned away and the parcel stays as it was. */
  refuse?: boolean | undefined
  /** A whole new order: clear the table and start with a flat carton. */
  fresh?: boolean | undefined
  /** Item to show going into the free gap. */
  free?: string | undefined
}
export interface Cue { tl: gsap.core.Timeline; steps: Step[] }

/** Where the camera settles once the parcel is closed. */
export const HOME = { az: 0.62, el: 0.42 }
export const homePts = (plan: Plan, c: Carton) => [...boxPts(c.outer, (plan.cutTo ?? c.outer.h) * U, 0, 0, 0.3), ...rulerPts(c.outer, Math.max(plan.cutTo ?? 0, c.outer.h * 0.8) * U, HOME.az)]

/** Every price between the table and the top of the uncut carton. */
export function bandsFor(o: Dims, actual: number, c: Courier, topMm: number): Band[] {
  const bands: Band[] = []
  const per = (c.slab * c.divisor) / (o.l * o.w)
  const least = slabUp(actual, c)
  let from = 0
  for (let billed = least; from < topMm && bands.length < 40; billed += c.slab) {
    const to = Math.min(topMm, (billed / c.slab) * per)
    if (to > from) bands.push({ from, to, cost: price(billed, c), billed })
    from = to
  }
  void volumetric
  return bands
}
