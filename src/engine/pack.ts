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
