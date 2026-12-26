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
