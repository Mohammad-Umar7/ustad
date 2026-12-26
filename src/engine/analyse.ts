import { ceilingFor } from './courier'
import { innerOf, solve, type SolveInput, wrapped } from './pack'
import type { Carton, Courier, Dims, OrderLine, Placement, Plan, Product, Solution, Turn } from './types'

export interface Block { x: number; y: number; z: number; dx: number; dy: number; dz: number }

/** How close the parcel is to the next price step, up and down. */
export interface Cliff { roomMm: number; roomG: number; nextCost: number; nextBilled: number }

export function cliff(plan: Plan, c: Courier): Cliff {
  const roomMm = ceilingFor(plan.bill.billed, plan.outer, c) - plan.outer.h
  return {
    roomMm: Math.max(0, Math.floor(roomMm + 1e-6)),
    roomG: Math.max(0, Math.floor(plan.bill.billed - plan.bill.actual)),
    nextCost: plan.bill.cost + c.nextSlab,
    nextBilled: plan.bill.billed + c.slab,
  }
}
