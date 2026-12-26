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

export type Up =
  | { t: 'hello'; table: Table; lang: string }
  | { t: 'table'; table: Table }
  | { t: 'mic'; on: boolean }
  | { t: 'ask'; id: number; text: string }
  | { t: 'facts'; id: number; said: string; facts: Record<string, unknown>; lang: string }
  | { t: 'guide'; id: number; steps: Record<string, unknown>[]; lang: string }
  | { t: 'say'; id: number; text: string; lang: string }
  | { t: 'hush' }

export type Down =
  | { t: 'mic'; state: 'on' | 'off' | 'failed' }
  | { t: 'voice'; on: boolean }
  | { t: 'hearing'; text: string }
  | { t: 'heard'; id: number; text: string; lang: string }
  | { t: 'do'; id: number; moves: Move[]; lang: string; ms: number }
  | { t: 'ignored'; id: number }
  | { t: 'line'; id: number; text: string }
  | { t: 'lines'; id: number; lines: string[] }
  | { t: 'said'; id: number }
  | { t: 'sorry'; id: number; why: 'busy' | 'offline' | 'limit' }
