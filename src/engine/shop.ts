import type { Carton, OrderLine, Product } from './types'

/** A small candle business. Every size here is one you can check with a tape measure. */
export const PRODUCTS: Product[] = [
  { id: 'giftbox', name: 'Candle gift box', size: { l: 170, w: 125, h: 52 }, weight: 360, pad: 8, upright: true, noStack: true, look: 'candle' },
  { id: 'jar', name: 'Jar candle', size: { l: 82, w: 82, h: 96 }, weight: 310, pad: 10, upright: true, noStack: false, look: 'jar' },
  { id: 'soap', name: 'Soap bar', size: { l: 88, w: 58, h: 28 }, weight: 110, pad: 2, upright: false, noStack: false, look: 'soap' },
  { id: 'mug', name: 'Clay mug', size: { l: 122, w: 92, h: 98 }, weight: 340, pad: 12, upright: true, noStack: true, look: 'mug' },
  { id: 'diary', name: 'Diary', size: { l: 210, w: 148, h: 22 }, weight: 330, pad: 2, upright: false, noStack: false, look: 'book' },
  { id: 'sachet', name: 'Wax melt sample', size: { l: 98, w: 58, h: 9 }, weight: 40, pad: 1, upright: false, noStack: false, look: 'sachet', freebie: true },
]

export const CARTONS: Carton[] = [
  { id: 'small', name: 'Small', outer: { l: 220, w: 150, h: 120 }, wall: 3, tare: 95, cuttable: true },
  { id: 'medium', name: 'Medium', outer: { l: 300, w: 200, h: 200 }, wall: 3, tare: 180, cuttable: true },
  { id: 'large', name: 'Large', outer: { l: 400, w: 300, h: 200 }, wall: 3, tare: 290, cuttable: true },
]

export const FIRST_ORDER: OrderLine[] = [{ productId: 'giftbox', qty: 2 }]
