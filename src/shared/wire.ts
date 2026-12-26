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

/** Speech frames are raw 24 kHz PCM behind a four-byte turn id. */
export const VOICE_RATE = 24000
export const MIC_RATE = 16000

export const LANGS = {
  hi: { name: 'हिन्दी', en: 'Hindi' }, en: { name: 'English', en: 'English' }, ta: { name: 'தமிழ்', en: 'Tamil' }, te: { name: 'తెలుగు', en: 'Telugu' },
  bn: { name: 'বাংলা', en: 'Bengali' }, mr: { name: 'मराठी', en: 'Marathi' }, gu: { name: 'ગુજરાતી', en: 'Gujarati' }, kn: { name: 'ಕನ್ನಡ', en: 'Kannada' },
  ml: { name: 'മലയാളം', en: 'Malayalam' }, pa: { name: 'ਪੰਜਾਬੀ', en: 'Punjabi' }, or: { name: 'ଓଡ଼ିଆ', en: 'Odia' },
} as const
export type Lang = keyof typeof LANGS
export const isLang = (s: string): s is Lang => s in LANGS

/** What the photo model points at. Points are 0..1000 across and down the photo. */
export type Ref = '500' | 'card' | 'a4' | 'none'
export interface Seen {
  name: string; kind: 'item' | 'carton'; shape: 'box' | 'round'; grams: number | null; fragile: boolean
  /** The note is there, but part of it is outside the photo. */
  refCut?: boolean
  ref: Ref; refCorners: [number, number][]; top: [number, number][]; foot: ([number, number] | null)[]; outline: [number, number, number, number]; body: [number, number]
}
