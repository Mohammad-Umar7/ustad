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
