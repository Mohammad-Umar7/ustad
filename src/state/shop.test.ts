import { beforeEach, describe, expect, it } from 'vitest'
import { solve } from '../engine/pack'
import { SURFACE } from '../engine/courier'
import { CARTONS, PRODUCTS } from '../engine/shop'
import type { Move } from '../shared/moves'
import { amend, apply, ratesFor, useShop } from './shop'

const go = (...m: Move[]) => apply(m, 'en'), order = () => Object.fromEntries(useShop.getState().order.map((l) => [l.productId, l.qty]))
const put = (o: Record<string, number>) => go({ op: 'clear' }, ...Object.entries(o).map(([item, qty]): Move => ({ op: 'set', item, qty })))
beforeEach(() => { amend({ products: PRODUCTS, cartons: CARTONS, courier: SURFACE }); put({ giftbox: 2 }) })

describe('mixed orders the search used to get wrong', () => {
  const cost = (o: Record<string, number>) => solve({ order: Object.entries(o).map(([productId, qty]) => ({ productId, qty })), products: PRODUCTS, cartons: CARTONS, courier: SURFACE }).best?.bill.cost
  it('puts flat things under fragile ones', () => {
    expect(cost({ giftbox: 1, soap: 1, mug: 1, diary: 1, sachet: 1 })).toBe(150)
    expect(cost({ giftbox: 2, soap: 1, mug: 1, diary: 2, sachet: 1 })).toBe(255)
    expect(cost({ giftbox: 1, soap: 3, diary: 1, sachet: 1 })).toBe(115)
  })
  it('does not refuse an order that fits', () => { expect(cost({ giftbox: 3, soap: 1, diary: 1, sachet: 2 })).toBeLessThanOrEqual(220) })
})

describe('what it says when something does not fit', () => {
  it('measures against the biggest box, not the smallest', () => {
    const o = go({ op: 'new', name: 'Pipe', l: 50, w: 10, h: 10, grams: 300, qty: 1 })
    expect(o.facts.problem).toBe('Pipe is 11.6 cm too long for the biggest box')
    expect(order()).toEqual({ giftbox: 2 })
  })
  it('names the thing that was just added', () => {
    go({ op: 'add', item: 'jar', qty: 1 })
    let last = go({ op: 'add', item: 'giftbox', qty: 1 }); for (let i = 0; i < 12 && !last.facts.problem; i++) last = go({ op: 'add', item: 'giftbox', qty: 1 })
    expect(last.facts.problem).toMatch(/no room left for another Candle gift box/)
  })
})

describe('smaller promises', () => {
  it('keeps the seller’s own rates when switching to air and back', () => {
    amend({ courier: { ...SURFACE, firstSlab: 40, nextSlab: 30 } })
    go({ op: 'mode', mode: 'air' }); go({ op: 'mode', mode: 'surface' }); go({ op: 'mode', mode: 'surface' })
    expect(useShop.getState().courier).toMatchObject({ mode: 'surface', firstSlab: 40, nextSlab: 30 })
    amend({ courier: SURFACE }); expect(ratesFor('surface')).toEqual(SURFACE)
  })
  it('adds the mug even when the free sample has to stay out', () => {
    for (const start of [{ giftbox: 2 }, { giftbox: 1 }, { giftbox: 3 }] as Record<string, number>[]) { put(start); go({ op: 'add', item: 'soap', qty: 1 }, { op: 'free', item: null }); expect(order().soap).toBe(1) }
  })
  it('empties', () => { go({ op: 'set', item: 'giftbox', qty: 0 }); expect(useShop.getState().sol).toBeNull() })
})
