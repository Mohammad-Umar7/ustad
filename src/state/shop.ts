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

/** Everything about the parcel that is worth saying out loud, already worded with units. */
export function parcelFacts(s: Snapshot, sol: Solution, all = false): Record<string, unknown> {
  const p = sol.best
  if (!p) return { order: list(s.order, s.products), problem: 'nothing here fits in any box they have' }
  const c = s.cartons.find((x) => x.id === p.cartonId)!, room = cliff(p, s.courier), was = sol.before?.bill.cost
  const saved = was ? was - p.bill.cost : 0
  return {
    box: c.name,
    ...(all ? { order: list(s.order, s.products), box_size: `${dimsCm(c.outer)} cm before cutting` } : {}),
    ...(p.cutTo !== null ? { cut_and_fold_box_down_to: `${cm(p.cutTo)} cm high` } : { cutting: 'no need to cut this box' }),
    price: rs(p.bill.cost),
    ...(saved > 0 ? { price_without_dabba: rs(was!), saved: rs(saved) } : { saved: "nothing, this was already the cheapest way" }),
    ...(all ? {
    why_this_price: `couriers charge for size or weight, whichever is more. This size counts as ${kg(p.bill.volumetric)}, the scale says ${Math.round(p.bill.actual)} g, and the higher one is rounded up to ${kg(p.bill.billed)}`,
    room_left: `it can get ${cm(room.roomMm)} cm taller or ${room.roomG} g heavier before the price jumps to ${rs(room.nextCost)}`,
    sent_by: s.courier.mode,
    } : {}),
  }
}

const NAMES_HI: Record<string, string> = { giftbox: 'गिफ्ट बॉक्स', jar: 'जार कैंडल', soap: 'साबुन', mug: 'मग', diary: 'डायरी', sachet: 'सैंपल' }

/** Said when the model is busy or tried to make a number up. */
function plain(lang: string, f: { price: string; saved?: string; cut?: string; problem?: string; same?: boolean }): string | undefined {
  if (lang === 'hi') return [f.problem, f.same ? `दाम वही रहेगा, ${f.price}।` : `कूरियर का खर्च ${f.price}।`, f.cut && `बॉक्स को ${f.cut} cm पर काटकर मोड़ो।`, f.saved && `${f.saved} बचेंगे।`].filter(Boolean).join(' ')
  if (lang === 'en') return [f.problem, f.same ? `The price stays at ${f.price}.` : `Shipping comes to ${f.price}.`, f.cut && `Cut and fold the box at ${f.cut} cm.`, f.saved && `That saves ${f.saved}.`].filter(Boolean).join(' ')
  return undefined
}
