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

/** Biggest empty rectangular space left in the carton. */
export function biggestGap(plan: Plan): Block | null {
  const { inner, placements: ps } = plan
  const cuts = (get: (p: Placement) => [number, number], max: number) =>
    [...new Set([0, max, ...ps.flatMap(get)])].filter((v) => v >= 0 && v <= max).sort((a, b) => a - b)
  const xs = cuts((p) => [p.x, p.x + p.dx], inner.l)
  const ys = cuts((p) => [p.y, p.y + p.dy], inner.w)
  const zs = cuts((p) => [p.z, p.z + p.dz], inner.h)
  let best: Block | null = null
  let bestV = 0
  for (let a = 0; a < xs.length; a++) for (let b = a + 1; b < xs.length; b++)
    for (let c = 0; c < ys.length; c++) for (let d = c + 1; d < ys.length; d++)
      for (let e = 0; e < zs.length; e++) for (let f = zs.length - 1; f > e; f--) {
        const g: Block = { x: xs[a]!, y: ys[c]!, z: zs[e]!, dx: xs[b]! - xs[a]!, dy: ys[d]! - ys[c]!, dz: zs[f]! - zs[e]! }
        const v = g.dx * g.dy * g.dz
        if (v <= bestV) break
        if (ps.every((p) => !meet(g, p))) { best = g; bestV = v; break }
      }
  return best
}
