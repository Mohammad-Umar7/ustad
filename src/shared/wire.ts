import type { Move } from './moves.js'

/** What the model is told about the table. Short on purpose. */
export interface Table {
  items: { id: string; name: string; cm: string; g: number }[]
  order: { id: string; qty: number }[]
  cartons: string[]
  parcel: string
  guide: string
  mode: string
}
