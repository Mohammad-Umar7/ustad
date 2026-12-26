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
