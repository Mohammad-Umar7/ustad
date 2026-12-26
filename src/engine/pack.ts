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

/**
 * Finds the lowest arrangement that fits a floor of `l` × `w` and stays under `maxH`.
 *
 * The same half-packed box can be reached in many orders, so each one is only ever worked on once. Most of the effort goes to
 * building strictly from the bottom up, once with fragile things last and once with big things first, and
 * only what is left goes to the free-for-all. `enough` says when a lower top could not change the price.
 */
export function lowestPacking(all: Item[], box: Dims, byId: Map<string, Product>, budget: { left: number }, enough: (top: number) => boolean = () => false): Found | null {
  let best: Found | null = null, bestCompact = Infinity
  const area = box.l * box.w, noTop = all.filter((i) => i.product.noStack)
  const floor = Math.max(0, all.reduce((s, i) => s + i.volume, 0) / area, ...all.map((i) => Math.min(...i.turns.filter((t) => fitsFloor(t, box)).map((t) => t.dz))))
  // Fragile things can never stand over one another, so together they have to fit side by side.
  if (noTop.reduce((s, i) => s + Math.min(...i.turns.filter((t) => fitsFloor(t, box)).map((t) => t.dx * t.dy)), 0) > area + EPS) return null
  const compact = (ps: Placement[]) => ps.reduce((s, p) => s + (p.x + p.dx) * p.dx * p.dy * p.dz * 1e-9 + (p.y + p.dy) * 1e-6, 0)

  const search = (items: Item[], upward: boolean, share: number) => {
    const placed: Placement[] = [], used = new Array<boolean>(items.length).fill(false)
    const seen = new Set<number>()
    let left = Math.min(share, budget.left)
    const begin = left
    const step = (top: number, low: number, id: number) => {
      if (left <= 0) return
      if (placed.length === items.length) {
        const c = compact(placed)
        if (!best || top < best.top - EPS || (top < best.top + EPS && c < bestCompact - 1e-9)) {
          best = { placements: placed.map((p) => ({ ...p })), top }
          bestCompact = c
        }
        return
      }
      const xs = uniq([0, ...placed.map((p) => p.x + p.dx)])
      const ys = uniq([0, ...placed.map((p) => p.y + p.dy)])
      const zs = uniq([0, ...placed.map((p) => p.z + p.dz)])
      let lastGroup = -1
      for (let i = 0; i < items.length; i++) {
        const item = items[i]!
        // Two of the same thing are interchangeable, so only ever try the first.
        if (used[i] || item.group === lastGroup) continue
        lastGroup = item.group
        used[i] = true
        for (const t of item.turns) {
          for (const z of zs) {
            if (upward && z < low - EPS) continue
            const newTop = Math.max(top, z + t.dz)
            if (newTop > box.h + EPS) continue
            if (best && newTop > best.top + EPS) continue
            for (const y of ys) {
              if (y + t.dy > box.w + EPS) continue
              for (const x of xs) {
                if (x + t.dx > box.l + EPS) continue
                if (--left <= 0) { used[i] = false; return }
                const p: Placement = { uid: item.uid, productId: item.product.id, x, y, z, dx: t.dx, dy: t.dy, dz: t.dz, turn: t.turn, pad: item.product.pad }
                if (!legal(p, item.product, placed, byId)) continue
                const next = (id + spot(item.group, p)) % 9007199254740881
                if (seen.has(next)) continue
                seen.add(next)
                placed.push(p)
                step(newTop, z, next)
                placed.pop()
                // Nothing can beat the tallest single item lying down.
                if (best && best.top <= floor + EPS && items.length > 5) { used[i] = false; return }
              }
            }
          }
        }
        used[i] = false
      }
    }
    step(0, 0, 0)
    budget.left -= begin - Math.max(0, left)
  }
  const total = budget.left, done = () => best !== null && (best.top <= floor + EPS || enough(best.top))
  const big = [...all].sort(biggest), soft = [...all].sort(fragileLast)
  search(big, true, total * 0.2)
  if (!done()) search(soft, true, total * 0.4)
  if (!done()) search(big, true, total * 0.2)
  if (!done()) search(big, false, budget.left)
  return best
}

const fitsFloor = (t: { dx: number; dy: number }, box: Dims) => t.dx <= box.l + EPS && t.dy <= box.w + EPS
const uniq = (v: number[]) => [...new Set(v.map((n) => Math.round(n * 100) / 100))].sort((a, b) => a - b)

const volumeOf = (ps: Placement[]) => ps.reduce((s, p) => s + p.dx * p.dy * p.dz, 0)

function makePlan(c: Carton, found: Found, cut: boolean, actual: number, courier: Courier): Plan {
  const minOuterH = Math.ceil(found.top + 4 * c.wall - EPS)
  const cutTo = cut && minOuterH < c.outer.h ? minOuterH : null
  const outer = { ...c.outer, h: cutTo ?? c.outer.h }
  const inner = innerOf(outer, c.wall)
  return {
    cartonId: c.id, placements: packOrder(found.placements), outer, inner, cutTo, minOuterH,
    bill: bill(outer, actual, courier),
    air: Math.max(0, inner.l * inner.w * inner.h - volumeOf(found.placements)) / 1000,
  }
}

/** The order hands would do it in: bottom layer first, back corner outwards. */
const packOrder = (ps: Placement[]) => [...ps].sort((a, b) => a.z - b.z || b.dx * b.dy * b.dz - a.dx * a.dy * a.dz || a.x - b.x || a.y - b.y)

function explain(items: Item[], box: Dims, need: number): NoFit {
  for (const it of items) {
    const shorts = it.turns.map((t) => Math.max(t.dx - box.l, t.dy - box.w, t.dz - box.h))
    const s = Math.min(...shorts)
    if (s > EPS) return { kind: 'too-big', productId: it.product.id, short: Math.ceil(s) }
  }
  const have = box.l * box.w * box.h
  if (need > have) return { kind: 'volume', need: need / 1000, have: have / 1000 }
  return { kind: 'no-room', short: null }
}

export interface SolveInput { order: OrderLine[]; products: Product[]; cartons: Carton[]; courier: Courier; allowCut?: boolean; effort?: number }

export function solve({ order, products, cartons, courier, allowCut = true, effort = 700_000 }: SolveInput): Solution {
  const byId = new Map(products.map((p) => [p.id, p]))
  const items = toItems(order, byId)
  if (!items.length) return { best: null, before: null, verdicts: [], tried: 0 }
  const goods = items.reduce((s, i) => s + i.product.weight, 0)
  const need = items.reduce((s, i) => s + i.volume, 0)
  let tried = 0

  const verdicts = cartons.map<Verdict>((c) => {
    const box = innerOf(c.outer, c.wall)
    const why = explain(items, box, need)
    if (why.kind !== 'no-room') return { cartonId: c.id, plan: null, uncut: null, why }
    const budget = { left: effort }
    // Below this height the parcel is billed by its weight, or cannot be cut at all: lower changes nothing.
    const cost = (top: number) => bill({ ...c.outer, h: allowCut && c.cuttable ? Math.min(c.outer.h, Math.ceil(top + 4 * c.wall)) : c.outer.h }, goods + c.tare, courier).cost
    const least = cost(Math.max(need / (box.l * box.w), ...items.map((i) => Math.min(...i.turns.map((t) => t.dz)))))
    const found = lowestPacking(items, box, byId, budget, (top) => cost(top) <= least)
    tried += effort - Math.max(0, budget.left)
    if (!found) return { cartonId: c.id, plan: null, uncut: null, why }
    const actual = goods + c.tare
    const uncut = makePlan(c, found, false, actual, courier)
    const cut = allowCut && c.cuttable ? makePlan(c, found, true, actual, courier) : uncut
    // Only pick up the knife when it actually saves money.
    return { cartonId: c.id, plan: cut.bill.cost < uncut.bill.cost ? cut : uncut, uncut, why: null }
  })

  const cheapest = (a: Plan | null, b: Plan | null) => {
    if (!a || !b) return a ?? b
    return (b.bill.cost - a.bill.cost || (b.cutTo ? 1 : 0) - (a.cutTo ? 1 : 0) || b.air - a.air) > 0 ? a : b
  }
  return {
    best: verdicts.reduce<Plan | null>((m, v) => cheapest(m, v.plan), null),
    before: verdicts.reduce<Plan | null>((m, v) => cheapest(m, v.uncut), null),
    verdicts, tried,
  }
}

/** A second opinion that shares no code path with the search. Returns every broken rule. */
export function audit(plan: Plan, order: OrderLine[], products: Product[]): string[] {
  const bad: string[] = []
  const byId = new Map(products.map((p) => [p.id, p]))
  for (const line of order) {
    const n = plan.placements.filter((p) => p.productId === line.productId).length
    if (n !== line.qty) bad.push(`${line.productId}: ${n} packed, ${line.qty} ordered`)
  }
  const { inner } = plan
  plan.placements.forEach((p, i) => {
    const prod = byId.get(p.productId)!
    const real = [prod.size.l, prod.size.w, prod.size.h].map((v) => v + 2 * prod.pad).sort((a, b) => a - b).join()
    if ([p.dx, p.dy, p.dz].sort((a, b) => a - b).join() !== real) bad.push(`${p.uid} changed size`)
    if (p.x < -EPS || p.y < -EPS || p.z < -EPS || p.x + p.dx > inner.l + EPS || p.y + p.dy > inner.w + EPS || p.z + p.dz > inner.h + EPS) bad.push(`${p.uid} pokes through the carton`)
    if (prod.upright && Math.abs(p.dz - prod.size.h - 2 * prod.pad) > EPS) bad.push(`${p.uid} is not upright`)
    plan.placements.forEach((q, j) => {
      if (j <= i) return
      const apart = p.x + p.dx <= q.x + EPS || q.x + q.dx <= p.x + EPS || p.y + p.dy <= q.y + EPS || q.y + q.dy <= p.y + EPS || p.z + p.dz <= q.z + EPS || q.z + q.dz <= p.z + EPS
      if (!apart) bad.push(`${p.uid} overlaps ${q.uid}`)
      const shareFloor = Math.min(p.x + p.dx, q.x + q.dx) - Math.max(p.x, q.x) > EPS && Math.min(p.y + p.dy, q.y + q.dy) - Math.max(p.y, q.y) > EPS
      if (shareFloor) {
        const under = p.z < q.z ? p : q
        if (byId.get(under.productId)!.noStack) bad.push(`something sits on ${under.uid}`)
      }
    })
  })
  return bad
}
