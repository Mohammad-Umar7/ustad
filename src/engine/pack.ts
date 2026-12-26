import { bill } from './courier'
import type { Carton, Courier, Dims, NoFit, OrderLine, Placement, Plan, Product, Solution, Turn, Verdict } from './types'

const EPS = 0.01
/** Share of an item's base that must rest on something. */
const SUPPORT = 0.7

const ALL_TURNS: Turn[] = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1], [1, 2, 0], [2, 1, 0]]

interface Item {
  uid: string; product: Product; group: number
  turns: { turn: Turn; dx: number; dy: number; dz: number }[]
  volume: number
}

export const wrapped = (p: Product): Dims => ({ l: p.size.l + 2 * p.pad, w: p.size.w + 2 * p.pad, h: p.size.h + 2 * p.pad })

export const innerOf = (outer: Dims, wall: number): Dims => ({
  l: outer.l - 2 * wall, w: outer.w - 2 * wall,
  // Two layers of flap at the bottom and two at the top.
  h: outer.h - 4 * wall,
})

function toItems(order: OrderLine[], products: Map<string, Product>): Item[] {
  const items: Item[] = []
  order.forEach((line, group) => {
    const product = products.get(line.productId)
    if (!product) return
    const s = wrapped(product)
    const axes = [s.l, s.w, s.h]
    const seen = new Set<string>()
    const turns = (product.upright ? ALL_TURNS.slice(0, 2) : ALL_TURNS).flatMap((turn) => {
      const [dx, dy, dz] = turn.map((a) => axes[a]!) as [number, number, number]
      const key = `${dx}|${dy}|${dz}`
      if (seen.has(key)) return []
      seen.add(key)
      return [{ turn, dx, dy, dz }]
    })
    for (let i = 0; i < line.qty; i++) items.push({ uid: `${product.id}#${i + 1}`, product, group, turns, volume: s.l * s.w * s.h })
  })
  return items
}

const over1 = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0)
const overlapArea = (a: Placement, b: Placement) =>
  Math.max(0, over1(a.x, a.x + a.dx, b.x, b.x + b.dx)) * Math.max(0, over1(a.y, a.y + a.dy, b.y, b.y + b.dy))
const clash = (a: Placement, b: Placement) =>
  over1(a.x, a.x + a.dx, b.x, b.x + b.dx) > EPS && over1(a.y, a.y + a.dy, b.y, b.y + b.dy) > EPS && over1(a.z, a.z + a.dz, b.z, b.z + b.dz) > EPS

/** Is `p` allowed where it is, given what is already in the box? */
function legal(p: Placement, item: Product, placed: Placement[], byId: Map<string, Product>): boolean {
  let held = 0
  for (const q of placed) {
    if (clash(p, q)) return false
    const area = overlapArea(p, q)
    if (area <= EPS) continue
    const below = byId.get(q.productId)!
    if (q.z + q.dz <= p.z + EPS) {
      if (below.noStack) return false
      if (Math.abs(q.z + q.dz - p.z) < EPS) {
        if (item.weight > below.weight * 1.5) return false
        held += area
      }
    } else if (item.noStack) return false
  }
  return p.z < EPS || held >= SUPPORT * p.dx * p.dy
}

interface Found { placements: Placement[]; top: number }

const biggest = (a: Item, b: Item) => b.volume - a.volume || a.group - b.group
const flat = (i: Item) => Math.max(...i.turns.map((t) => t.dx * t.dy))
/** Things that must have nothing on top go in last, so there is still a floor to put the others on. */
const fragileLast = (a: Item, b: Item) => Number(!!a.product.noStack) - Number(!!b.product.noStack) || flat(b) - flat(a) || a.group - b.group

/** A number for one thing in one spot. Adding them up names a half-packed box whatever order it was filled in. */
function spot(group: number, p: Placement): number {
  let a = 0x9e3779b9 ^ group, b = 0x85ebca6b + group
  for (const v of [p.x, p.y, p.z, p.dx, p.dy, p.dz]) {
    const n = Math.round(v * 100)
    a = Math.imul(a ^ n, 0x01000193); a ^= a >>> 15
    b = Math.imul(b + n, 0xc2b2ae35); b ^= b >>> 13
  }
  return (a >>> 0) * 0x100000 + (b >>> 12)
}
