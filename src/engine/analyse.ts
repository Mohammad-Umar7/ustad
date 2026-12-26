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

const span = (a: number, al: number, b: number, bl: number) => Math.min(a + al, b + bl) - Math.max(a, b)
function meet(a: Block, b: Block): Block | null {
  const dx = span(a.x, a.dx, b.x, b.dx), dy = span(a.y, a.dy, b.y, b.dy), dz = span(a.z, a.dz, b.z, b.dz)
  if (dx < 0.01 || dy < 0.01 || dz < 0.01) return null
  return { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z), dx, dy, dz }
}

export interface Collision {
  /** Where it was tried: the position that comes closest to fitting. */
  at: Placement
  hits: Block[]
  /** Millimetres missing in the best direction. */
  short: number
  axis: 'length' | 'width' | 'height'
}

/** Pushes one more item into a finished parcel and reports exactly what it hits. */
export function collide(plan: Plan, carton: Carton, extra: Product): Collision | null {
  const full = innerOf(carton.outer, carton.wall)
  const s = wrapped(extra)
  const axes = [s.l, s.w, s.h]
  const turns: Turn[] = extra.upright ? [[0, 1, 2], [1, 0, 2]] : [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1], [1, 2, 0], [2, 1, 0]]
  let best: (Collision & { score: number }) | null = null
  for (const turn of turns) {
    const [dx, dy, dz] = turn.map((a) => axes[a]!) as [number, number, number]
    if (dx > full.l || dy > full.w || dz > full.h) continue
    const xs = [0, full.l - dx, ...plan.placements.map((p) => p.x + p.dx)].filter((v) => v >= 0 && v + dx <= full.l)
    const ys = [0, full.w - dy, ...plan.placements.map((p) => p.y + p.dy)].filter((v) => v >= 0 && v + dy <= full.w)
    for (const x of xs) for (const y of ys) {
      const at: Placement = { uid: `${extra.id}#x`, productId: extra.id, x, y, z: 0, dx, dy, dz, turn, pad: extra.pad }
      const hits = plan.placements.flatMap((p) => meet(at, p) ?? [])
      if (!hits.length) continue
      // How far the floor would have to grow for it to sit beside everything it hits.
      const alongX = Math.max(...hits.map((h) => h.dx)), alongY = Math.max(...hits.map((h) => h.dy))
      const short = Math.ceil(Math.min(alongX, alongY))
      const score = short * 1e6 + hits.reduce((v, h) => v + h.dx * h.dy * h.dz, 0) / 1e3
      if (!best || score < best.score) best = { at, hits, short, axis: alongX <= alongY ? 'length' : 'width', score }
    }
  }
  if (!best) return null
  const { score: _score, ...rest } = best
  return rest
}

export const addTo = (order: OrderLine[], productId: string, n = 1): OrderLine[] => {
  const hit = order.some((l) => l.productId === productId)
  const next = hit ? order.map((l) => (l.productId === productId ? { ...l, qty: l.qty + n } : l)) : [...order, { productId, qty: n }]
  return next.filter((l) => l.qty > 0)
}

/** Things that can ride along without moving the price. */
export function freeRiders(input: SolveInput, now: Plan): { productId: string; plan: Plan }[] {
  return input.products.flatMap((p) => {
    if (!p.freebie) return []
    const cartons = input.cartons.filter((c) => c.id === now.cartonId)
    const plan = solve({ ...input, cartons, order: addTo(input.order, p.id), effort: 300_000 }).best
    return plan && plan.bill.cost <= now.bill.cost ? [{ productId: p.id, plan }] : []
  })
}

/** What the seller's own rule costs them: the same order with stacking allowed. */
export function ifStackingAllowed(input: SolveInput): Solution | null {
  const ids = new Set(input.order.map((l) => l.productId))
  if (!input.products.some((p) => ids.has(p.id) && p.noStack)) return null
  return solve({ ...input, products: input.products.map((p) => ({ ...p, noStack: false })) })
}

export const cm = (mm: number) => Math.round(mm) / 10
export const dimsCm = (d: Dims) => `${cm(d.l)} × ${cm(d.w)} × ${cm(d.h)}`
