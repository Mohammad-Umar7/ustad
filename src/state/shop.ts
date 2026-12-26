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

/**
 * Runs what was asked. The solver decides everything here; the language model only
 * chose which moves to make and will only put these facts into words.
 */
export function apply(moves: Move[], lang: string): Outcome {
  const now = useShop.getState(), was = now.sol?.best ?? null
  const d: Snapshot = only(now)
  let changed = false, asked: Show['kind'] | null = null
  let free: { item: string | null } | null = null
  let added: { id: string; qty: number } | null = null, adds = 0
  const did: string[] = []
  const name = (id: string) => d.products.find((p) => p.id === id)!.name

  for (const m of moves) switch (m.op) {
    case 'clear': d.order = []; d.limit = null; changed = true; break
    case 'set': d.order = !m.qty ? d.order.filter((l) => l.productId !== m.item) : d.order.some((l) => l.productId === m.item) ? d.order.map((l) => (l.productId === m.item ? { ...l, qty: m.qty } : l)) : [...d.order, { productId: m.item, qty: m.qty }]; changed = true; did.push(m.qty ? `order has ${m.qty} ${name(m.item)}` : `took out every ${name(m.item)}`); break
    case 'add': d.order = addTo(d.order, m.item, m.qty); changed = true; if (m.qty > 0) { added = { id: m.item, qty: m.qty }; adds++ } did.push(`${m.qty > 0 ? 'added' : 'took out'} ${Math.abs(m.qty)} ${name(m.item)}`); break
    case 'new': { const p = newProduct(d.products, m.name, m.l, m.w, m.h, m.grams, m.also); d.products = [...d.products, p]; if (m.qty) d.order = addTo(d.order, p.id, m.qty); changed = true; did.push(`added ${m.qty} ${m.name}, ${dimsCm(p.size)} cm`); break }
    case 'carton': { const c = newCarton(d.cartons, m.l, m.w, m.h); d.cartons = [...d.cartons, c]; changed = true; did.push(`they also have a ${dimsCm(c.outer)} cm box`); break }
    case 'out': did.push(`no more ${d.cartons.find((c) => c.id === m.box)?.name ?? ''} boxes`); d.cartons = d.cartons.filter((c) => c.id !== m.box); changed = true; break
    case 'rule': d.products = d.products.map((p) => (p.id !== m.item ? p : { ...p, noStack: m.rule === 'nostack' ? true : m.rule === 'stack' ? false : p.noStack, upright: m.rule === 'upright' ? true : m.rule === 'anyway' ? false : p.upright })); changed = true; did.push({ nostack: `nothing goes on top of ${name(m.item)}`, stack: `${name(m.item)} can be stacked`, upright: `${name(m.item)} stays upright`, anyway: `${name(m.item)} can lie on any side` }[m.rule]); break
    case 'limit': d.limit = m.grams; changed = true; break
    case 'mode': if (m.mode === d.courier.mode) break; d.courier = ratesFor(m.mode); changed = true; did.push(`now by ${m.mode}`); break
    case 'free': free = { item: m.item }; break
    case 'undo': { const back = now.past.at(-1); if (back) { useShop.setState({ past: now.past.slice(0, -1) }); Object.assign(d, back); changed = true; did.push('went back to before') } break }
    case 'pack': asked = 'guide'; break
    case 'ask': case 'chat': case 'none': break
    default: asked = m.op
  }

  if (free && changed) {
    // "Add a mug and a free sample": the mug goes in whatever happens to the sample.
    const next = d.order.length ? run(d)?.best : null, look = { order: d.order, products: d.products, cartons: d.cartons, courier: d.courier }
    const riders = next ? freeRiders(look, next) : [], pick = riders.find((r) => r.productId === free!.item) ?? riders[0]
    if (pick) { d.order = addTo(d.order, pick.productId); did.push(`one ${name(pick.productId)} rides along free`) } else if (next) did.push('no free sample this time, it would raise the price')
  } else if (free && was) {
    const riders = freeRiders({ order: d.order, products: d.products, cartons: d.cartons, courier: d.courier }, was)
    const pick = riders.find((r) => r.productId === free!.item) ?? riders[0]
    if (pick) {
      const uid = `${pick.productId}#${d.order.find((l) => l.productId === pick.productId)?.qty ?? 0}`
      d.order = addTo(d.order, pick.productId)
      const sol = run(d)!, best = sol.best!
      commit(now, d, sol)
      const price = rs(best.bill.cost)
      return { show: { kind: 'act', plan: best, free: freshUid(was, best, pick.productId) ?? uid }, facts: { yes: `one ${name(pick.productId)} rides along free, it slides into empty space`, price_stays: price, still_room_for: `${cliff(best, d.courier).roomG} g`, plain: plain(lang, { price, same: true }) } }
    }
    const f = d.products.find((p) => p.freebie), more = f && run({ ...d, order: addTo(d.order, f.id) })?.best
    return { show: { kind: 'still' }, facts: { no: 'not for free this time', price_now: rs(was.bill.cost), ...(more ? { price_with_sample: rs(more.bill.cost) } : { why: 'it does not fit' }), plain: plain(lang, { price: rs(was.bill.cost) }) } }
  }

  if (!changed) return { show: { kind: asked ?? 'still' }, facts: { ...(now.sol ? parcelFacts(now, now.sol, true) : { order: 'empty' }), ...(asked ? { did: asked } : { answer: 'answer what they asked using these facts' }), plain: was ? plain(lang, { price: rs(was.bill.cost) }) : undefined } }

  if (!d.order.length) { commit(now, d, null); return { show: { kind: 'still' }, facts: { order: 'empty now, ask what they are shipping' } } }

  const sol = run(d)!
  const extra = added && adds === 1 ? d.products.find((p) => p.id === added!.id)! : null
  const oldBox = was && now.cartons.find((c) => c.id === was.cartonId)

  if (!sol.best) {
    // Nothing they own can hold it. Show why, and leave the parcel as it was.
    const lone = d.order.flatMap((l) => { const s = run({ ...d, order: [{ productId: l.productId, qty: 1 }] }); return s && !s.best ? [{ p: d.products.find((x) => x.id === l.productId)!, by: Math.min(...s.verdicts.map((v) => (v.why?.kind === 'too-big' ? v.why.short : Infinity))) }] : [] })[0]
    const last = moves.reduce<Product | null>((m, x) => (x.op === 'add' && x.qty > 0 || x.op === 'set' && x.qty > 0 ? d.products.find((p) => p.id === x.item) ?? m : x.op === 'new' ? d.products.at(-1)! : m), null)
    const why = lone ? (Number.isFinite(lone.by) ? `${lone.p.name} is ${cm(lone.by)} cm too long for the biggest box` : `${lone.p.name} does not fit in any box`)
      : last && d.order.length + d.order[0]!.qty > 2 && !moves.some((m) => m.op === 'clear') ? `no room left for ${now.order.some((l) => l.productId === last.id) ? 'another ' : 'the '}${last.name}, even in the biggest box` : 'no box they have can hold all of this together'
    useShop.setState({ trouble: why })
    const hit = extra && was && oldBox ? collide(was, oldBox, extra) : null
    return { show: hit && was ? { kind: 'act', plan: was, refuse: true, clash: { product: extra!, hit, text: `${cm(hit.short)} cm short` } } : { kind: 'still' }, facts: { problem: why, kept: 'the parcel stays as it was', try: 'split it into two parcels, or tell Dabba about a bigger box', plain: lang === 'hi' ? 'यह किसी भी बॉक्स में नहीं आएगा। दो पार्सल बना लो।' : lang === 'en' ? 'That will not fit in any box you have. Split it into two parcels.' : undefined } }
  }

  commit(now, d, sol)
  const best = sol.best, hit = extra && was && oldBox && best.cartonId !== was.cartonId ? collide(was, oldBox, extra) : null
  const short = hit ? cm(hit.short) : 0
  // A whole new order is on the table for them to see. Reading it back is noise.
  const anew = moves.some((m) => m.op === 'clear')
  const facts: Record<string, unknown> = { did: anew ? 'packed it the way they asked' : did.join('; '), ...parcelFacts(d, sol) }
  if (was && !anew) { const diff = best.bill.cost - was.bill.cost; facts.price_change = diff === 0 ? 'same price as before' : `${diff > 0 ? 'up' : 'down'} ${rs(Math.abs(diff))}, it was ${rs(was.bill.cost)}`; if (diff > 0) { delete facts.saved; delete facts.price_without_dabba } }
  if (hit) facts.problem = `the extra ${name(extra!.id)} is ${short} cm short of room in the ${oldBox!.name} box, so it moves to the ${d.cartons.find((c) => c.id === best.cartonId)!.name} box`
  if (d.limit !== null) {
    const ok = best.bill.billed <= d.limit
    facts.their_limit = ok ? `yes, it is billed within ${kg(d.limit)}` : `no, it cannot go under ${kg(d.limit)}, the least possible is ${kg(best.bill.billed)}`
    if (!ok) { const loose = ifStackingAllowed({ order: d.order, products: d.products, cartons: d.cartons, courier: d.courier })?.best; if (loose && loose.bill.billed <= d.limit) facts.way_out = `if they allow stacking it comes to ${kg(loose.bill.billed)} and ${rs(loose.bill.cost)}` }
  }
  const saved = (sol.before?.bill.cost ?? 0) - best.bill.cost
  facts.plain = plain(lang, {
    price: rs(best.bill.cost), ...(best.cutTo !== null ? { cut: String(cm(best.cutTo)) } : {}), ...(saved > 0 ? { saved: rs(saved) } : {}),
    ...(hit ? { problem: lang === 'hi' ? `${NAMES_HI[extra!.id] ?? extra!.name} के लिए ${short} cm जगह कम है, इसलिए बड़ा बॉक्स लो।` : `The extra ${extra!.name.toLowerCase()} is ${short} cm short of room, so take the bigger box.` } : {}),
  })
  return { show: { kind: 'act', plan: best, ...(hit ? { clash: { product: extra!, hit, text: `${short} cm short` } } : {}), fresh: anew }, facts }
}

const PARCELS = /order|parcel|packet|shipment|daily|day|month|week|रोज|दिन|महीन|हफ्त|हफ़्त|ऑर्डर|आर्डर|पार्सल|roz|mahin|ஆர்டர்|பார்சல்|மாச|தினம்|ఆర్డర్|పార్సి|రోజు|నెల|অর্ডার|পার্সেল|দিন|মাস|ઓર્ડર|પાર્સલ|રોજ|મહિન|ಆರ್ಡರ್|ಪಾರ್ಸೆಲ್|ದಿನ|ತಿಂಗಳ|ഓർഡർ|പാഴ്സ|ദിവസ|മാസ|ਆਰਡਰ|ਪਾਰਸਲ|ਰੋਜ਼|ਮਹੀਨ|ଅର୍ଡର|ପାର୍ସଲ|ଦିନ|ମାସ/i
const DAILY = /\bdaily|a day|per day|every day|roz|रोज|दररोज|தினம்|రోజు|রোজ|প্রতিদিন|રોજ|ದಿನ|ദിവസ|ਰੋਜ਼|ଦିନ/i, MONTH = /month|mahin|महीन|महिन|மாச|மாத|నెల|মাস|মাসে|મહિન|ತಿಂಗಳ|മാസ|ਮਹੀਨ|ମାସ/i
/** "I ship 40 of these a day, what do I save?" The sum is done here, never by the model. */
export function inBulk(said: string): Record<string, string> {
  const p = useShop.getState().sol, n = numbersIn(said).find((x) => Number.isInteger(x) && x >= 2 && x <= 100_000)
  if (!p?.best || n === undefined || !PARCELS.test(said)) return {}
  const saved = (p.before?.bill.cost ?? 0) - p.best.bill.cost
  const month = DAILY.test(said) && MONTH.test(said)
  return { ...(month && saved > 0 ? { [`in_a_month_of_30_days_at_${n}_a_day`]: `${rs(n * 30 * saved)} saved in all` } : {}), [`for_${n}_parcels_like_this`]: `courier costs ${rs(n * p.best.bill.cost)} in all${saved > 0 ? `, that is ${rs(n * saved)} saved in all, at ${rs(saved)} each` : ', nothing more to save on these'}` }
}

/** Changes made by hand that have no spoken move, such as the courier's own rates. */
export function amend(patch: Partial<Snapshot>): Outcome {
  const now = useShop.getState(), d = { ...only(now), ...patch }, sol = run(d)
  if (sol && !sol.best) { useShop.setState({ trouble: 'Without that box, this order has nowhere to go' }); return { show: { kind: 'still' }, facts: {} } }
  commit(now, d, sol)
  return { show: sol?.best ? { kind: 'act', plan: sol.best } : { kind: 'still' }, facts: {} }
}

const freshUid = (a: Plan, b: Plan, id: string) => { const had = new Set(a.placements.map((p) => p.uid)); return b.placements.find((p) => p.productId === id && !had.has(p.uid))?.uid }

function commit(now: Shop, d: Snapshot, sol: Solution | null) {
  const undone = now.past.length !== useShop.getState().past.length
  keep(d)
  useShop.setState({ ...d, sol, trouble: '', ...(undone ? {} : { past: [...now.past.slice(-30), only(now)] }) })
}

/** The short version of the table that goes to the model. */
export function tableFor(guideNote: string): Table {
  const s = useShop.getState(), p = s.sol?.best
  return {
    items: s.products.map((x) => ({ id: x.id, name: x.name, cm: dimsCm(x.size).replace(/ × /g, 'x'), g: x.weight })),
    order: s.order.map((l) => ({ id: l.productId, qty: l.qty })),
    cartons: s.cartons.map((c) => `${c.id} ${dimsCm(c.outer).replace(/ × /g, 'x')}`),
    parcel: p ? `${p.cartonId}${p.cutTo ? ` cut to ${cm(p.cutTo)} cm` : ''}, billed ${kg(p.bill.billed)}, ${rs(p.bill.cost)}` : '',
    guide: guideNote, mode: s.courier.mode,
  }
}
