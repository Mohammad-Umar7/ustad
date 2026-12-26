import type { Product } from '../engine/types.js'

/**
 * The little language the model speaks to the app. One move per line, plain words.
 * It is about a quarter of the tokens of the same thing in JSON, so the box starts
 * moving sooner, and anything that does not parse is simply dropped.
 */
export type Move =
  | { op: 'set'; item: string; qty: number }
  | { op: 'add'; item: string; qty: number }
  | { op: 'clear' }
  | { op: 'rule'; item: string; rule: 'nostack' | 'stack' | 'upright' | 'anyway' }
  | { op: 'limit'; grams: number | null }
  | { op: 'mode'; mode: 'surface' | 'air' }
  | { op: 'new'; name: string; l: number; w: number; h: number; grams: number; qty: number; also?: Partial<Product> }
  | { op: 'carton'; l: number; w: number; h: number }
  | { op: 'out'; box: string }
  | { op: 'free'; item: string | null }
  | { op: 'pack' | 'next' | 'back' | 'repeat' | 'stop' | 'undo' | 'compare' | 'inside' | 'close' | 'turn' | 'ask' | 'chat' | 'none' }
