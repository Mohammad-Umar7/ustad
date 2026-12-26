import { bill } from './courier'
import type { Carton, Courier, Dims, NoFit, OrderLine, Placement, Plan, Product, Solution, Turn, Verdict } from './types'

const EPS = 0.01
/** Share of an item's base that must rest on something. */
const SUPPORT = 0.7

const ALL_TURNS: Turn[] = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1], [1, 2, 0], [2, 1, 0]]
