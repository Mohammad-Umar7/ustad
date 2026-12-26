import { describe, expect, it } from 'vitest'
import { addTo, biggestGap, cliff, collide, freeRiders, ifStackingAllowed } from './analyse'
import { AIR, bill, price, slabUp, SURFACE, volumetric } from './courier'
import { audit, solve } from './pack'
import { CARTONS, FIRST_ORDER, PRODUCTS } from './shop'
import type { OrderLine, Product } from './types'

const base = { products: PRODUCTS, cartons: CARTONS, courier: SURFACE }

describe('courier maths', () => {
  it('matches the published formula', () => {
    expect(volumetric({ l: 300, w: 200, h: 200 }, SURFACE)).toBe(2400)
    expect(volumetric({ l: 300, w: 200, h: 80 }, SURFACE)).toBe(960)
    expect(volumetric({ l: 300, w: 200, h: 80 }, AIR)).toBe(1200)
  })
  it('rounds up to the next slab, but not past an exact one', () => {
    expect(slabUp(960, SURFACE)).toBe(1000)
    expect(slabUp(1000, SURFACE)).toBe(1000)
    expect(slabUp(1000.1, SURFACE)).toBe(1500)
    expect(slabUp(3, SURFACE)).toBe(500)
  })
  it('jumps in price 4 mm later', () => {
    const at = (h: number) => bill({ l: 300, w: 200, h }, 900, SURFACE)
    expect(at(80).billed).toBe(1000)
    expect(at(83).billed).toBe(1000)
    expect(at(84).billed).toBe(1500)
    expect(at(84).cost - at(83).cost).toBe(SURFACE.nextSlab)
  })
  it('prices slabs', () => {
    expect(price(500, SURFACE)).toBe(45)
    expect(price(2500, SURFACE)).toBe(45 + 4 * 35)
  })
})

describe('the demo order', () => {
  const s = solve({ ...base, order: FIRST_ORDER })
  it('cuts the medium carton down to 8 cm', () => {
    expect(s.best).toMatchObject({ cartonId: 'medium', cutTo: 80 })
    expect(s.best!.bill).toMatchObject({ actual: 900, volumetric: 960, billed: 1000 })
    expect(s.before!.bill).toMatchObject({ volumetric: 2400, billed: 2500 })
    expect(audit(s.best!, FIRST_ORDER, PRODUCTS)).toEqual([])
  })
  it('knows how close the next price step is', () => {
    expect(cliff(s.best!, SURFACE)).toMatchObject({ roomMm: 3, roomG: 100, nextBilled: 1500 })
  })
  it('slips a sample into the gap for free', () => {
    const free = freeRiders({ ...base, order: FIRST_ORDER }, s.best!)
    expect(free.map((f) => f.productId)).toEqual(['sachet'])
    expect(audit(free[0]!.plan, addTo(FIRST_ORDER, 'sachet'), PRODUCTS)).toEqual([])
    expect(free[0]!.plan.bill.cost).toBe(s.best!.bill.cost)
    expect(biggestGap(s.best!)).not.toBeNull()
  })
  it('refuses a third box, says by how much, and finds the next carton', () => {
    const order = addTo(FIRST_ORDER, 'giftbox')
    const three = solve({ ...base, order })
    expect(three.verdicts.find((v) => v.cartonId === 'medium')!.plan).toBeNull()
    expect(three.best!.cartonId).toBe('large')
    const hit = collide(s.best!, CARTONS[1]!, PRODUCTS[0]!)!
    expect(hit.short).toBeGreaterThan(0)
    expect(hit.hits.length).toBeGreaterThan(0)
    const loose = ifStackingAllowed({ ...base, order })!
    expect(loose.verdicts.find((v) => v.cartonId === 'medium')!.plan).not.toBeNull()
  })
})

describe('the checker itself', () => {
  const plan = solve({ ...base, order: FIRST_ORDER }).best!
  const broken = (f: (p: typeof plan) => void) => { const c = structuredClone(plan); f(c); return audit(c, FIRST_ORDER, PRODUCTS).join('; ') }
  it('catches every kind of bad packing', () => {
    expect(broken((p) => { p.placements[1]!.x -= 5 })).toMatch(/overlaps/)
    expect(broken((p) => { p.placements[1]!.x += 50 })).toMatch(/pokes through/)
    expect(broken((p) => { p.placements.pop() })).toMatch(/1 packed, 2 ordered/)
    expect(broken((p) => { p.placements[0]!.dx -= 10 })).toMatch(/changed size/)
    expect(broken((p) => { p.inner.h = 500; Object.assign(p.placements[1]!, { x: 0, y: 0, z: 68 }) })).toMatch(/sits on/)
    expect(broken((p) => { const a = p.placements[0]!; [a.dx, a.dz] = [a.dz, a.dx] })).toMatch(/not upright/)
  })
})

describe('honesty', () => {
  it('does not cut a carton when cutting saves nothing', () => {
    const lead: Product = { ...PRODUCTS[2]!, id: 'lead', weight: 2300 }
    const s = solve({ ...base, products: [lead], order: [{ productId: 'lead', qty: 1 }] })
    expect(s.best!.cutTo).toBeNull()
    expect(s.best!.bill.basis).toBe('weight')
    expect(s.best!.bill.cost).toBe(s.before!.bill.cost)
  })
  it('says when something is simply too big', () => {
    const big: Product = { ...PRODUCTS[0]!, id: 'big', size: { l: 600, w: 100, h: 50 } }
    const s = solve({ ...base, products: [big], order: [{ productId: 'big', qty: 1 }] })
    expect(s.best).toBeNull()
    expect(s.verdicts.every((v) => v.why?.kind === 'too-big')).toBe(true)
  })
  it('handles an empty order', () => expect(solve({ ...base, order: [] }).best).toBeNull())
})

/** Small seeded generator, so a failure can be replayed. */
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)

describe('300 random orders', () => {
  it('never breaks a packing rule, and never costs more than not cutting', () => {
    const r = rng(20261226)
    let packed = 0, slowest = 0
    for (let n = 0; n < 300; n++) {
      const order: OrderLine[] = PRODUCTS.flatMap((p) => (r() < 0.45 ? [{ productId: p.id, qty: 1 + Math.floor(r() * 3) }] : []))
      const courier = r() < 0.5 ? SURFACE : AIR
      const t = performance.now()
      const s = solve({ ...base, order, courier, effort: 40_000 })
      slowest = Math.max(slowest, performance.now() - t)
      for (const v of s.verdicts) for (const plan of [v.plan, v.uncut]) if (plan) expect(audit(plan, order, PRODUCTS), `order ${n}`).toEqual([])
      if (s.best) { packed++; expect(s.best.bill.cost).toBeLessThanOrEqual(s.before!.bill.cost) }
    }
    console.log(`packed ${packed}/300, slowest ${slowest.toFixed(0)} ms`)
    expect(packed).toBeGreaterThan(150)
  }, 60_000)
})
