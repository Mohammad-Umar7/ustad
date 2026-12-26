import { numbersIn } from '../shared/moves'
import { create } from 'zustand'
import { addTo, cliff, cm, type Collision, collide, dimsCm, freeRiders, ifStackingAllowed } from '../engine/analyse'
import { AIR, SURFACE } from '../engine/courier'
import { solve } from '../engine/pack'
import { CARTONS, FIRST_ORDER, PRODUCTS } from '../engine/shop'
import type { Carton, Courier, OrderLine, Plan, Product, Solution } from '../engine/types'
import type { Move } from '../shared/moves'
import type { Table } from '../shared/wire'

/** The shop: what is being shipped, in what, and what the solver says about it. */

export interface Snapshot { products: Product[]; cartons: Carton[]; order: OrderLine[]; courier: Courier; limit: number | null }
export interface Shop extends Snapshot { sol: Solution | null; past: Snapshot[]; trouble: string }

export type Show =
  | { kind: 'act'; plan: Plan; clash?: { product: Product; hit: Collision; text: string }; refuse?: boolean; free?: string; fresh?: boolean }
  | { kind: 'guide' | 'next' | 'back' | 'repeat' | 'stop' | 'compare' | 'inside' | 'close' | 'turn' | 'still' }

export interface Outcome { show: Show; facts: Record<string, unknown> }

const start: Snapshot = { products: PRODUCTS, cartons: CARTONS, order: FIRST_ORDER, courier: SURFACE, limit: null }

/** The seller's own things, boxes and rates are still here next time. The order starts fresh. */
const KEPT = 'dabba-shop-1'
function kept(): Snapshot {
  try {
    const k = JSON.parse(localStorage.getItem(KEPT) ?? '') as Partial<Snapshot>
    const s = { ...start, ...(k.products?.length ? { products: k.products } : {}), ...(k.cartons?.length ? { cartons: k.cartons } : {}), ...(k.courier?.slab ? { courier: k.courier } : {}) }
    return run(s)?.best ? s : { ...s, order: [] }
  } catch { return start }
}
/** The seller's own rates for each way of sending, so switching back and forth keeps them. */
const rates: Partial<Record<Courier['mode'], Courier>> = (() => { try { return (JSON.parse(localStorage.getItem(KEPT) ?? '') as { rates?: Partial<Record<Courier['mode'], Courier>> }).rates ?? {} } catch { return {} } })()
export const ratesFor = (mode: Courier['mode']): Courier => rates[mode] ?? (mode === 'air' ? AIR : SURFACE)
const keep = (s: Snapshot) => { rates[s.courier.mode] = s.courier; try { localStorage.setItem(KEPT, JSON.stringify({ products: s.products, cartons: s.cartons, courier: s.courier, rates })) } catch { /* full or blocked: it just will not be remembered */ } }

const run = (s: Snapshot) => (s.order.length ? solve({ order: s.order, products: s.products, cartons: s.cartons, courier: s.courier, allowCut: true }) : null)

const first = kept()
export const useShop = create<Shop>(() => ({ ...first, sol: run(first), past: [], trouble: '' }))

const only = (s: Shop): Snapshot => ({ products: s.products, cartons: s.cartons, order: s.order, courier: s.courier, limit: s.limit })
export const kg = (g: number) => `${Math.round(g / 10) / 100} kg`
export const rs = (n: number) => `₹${Math.round(n)}`
const list = (o: OrderLine[], ps: Product[]) => o.map((l) => `${l.qty} ${ps.find((p) => p.id === l.productId)?.name ?? ''}`).join(', ')
const slug = (name: string, taken: Set<string>) => {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14) || 'item'
  let id = base; for (let n = 2; taken.has(id); n++) id = `${base}${n}`
  return id
}

export const newProduct = (ps: Product[], name: string, l: number, w: number, h: number, grams: number, also: Partial<Product> = {}): Product => ({
  id: slug(name, new Set(ps.map((p) => p.id))), name, size: { l: Math.round(l * 10), w: Math.round(w * 10), h: Math.round(h * 10) }, weight: Math.round(grams), pad: 5, upright: false, noStack: false, look: 'plain', ...also,
})
export const newCarton = (cs: Carton[], l: number, w: number, h: number): Carton => {
  const [a, b] = l >= w ? [l, w] : [w, l]
  let n = 1; while (cs.some((c) => c.id === `own${n > 1 ? n : ''}`)) n++
  return {
    id: `own${n > 1 ? n : ''}`, name: `Own${n > 1 ? ` ${n}` : ''}`, outer: { l: Math.round(a * 10), w: Math.round(b * 10), h: Math.round(h * 10) }, wall: 3, cuttable: true,
    tare: Math.round(0.045 * (2 * (a + b) * h + 2 * (a * b + b * b))),
  }
}
