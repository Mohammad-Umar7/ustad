import type { IncomingMessage } from 'node:http'
import WebSocket from 'ws'
import { inScript, inStep, invented, langOf, parseMoves, quick } from '../src/shared/moves.js'
import { type Down, isLang, type Lang, type Table, type Up } from '../src/shared/wire.js'
import { sameSite } from './guard.js'
import { guideTurns, hearTurns, speakTurns } from './prompts.js'
import { chat, chatStream, Ear, hasKey, meantForDabba, voice } from './sarvam.js'

/** One person at the counter: their microphone, their table, and Dabba's voice, on one socket. */

const MAX_TURNS = 80
const MAX_TEXT = 400
/** Everything that costs something counts: replies, spoken lines, packing guides. */
const MAX_WORK = 300
const MAX_FACTS = 6_000
const perIp = new Map<string, number[]>()
const allowed = (ip: string) => {
  const now = Date.now(), recent = (perIp.get(ip) ?? []).filter((t) => now - t < 60_000)
  recent.push(now); perIp.set(ip, recent)
  if (perIp.size > 5000) perIp.clear()
  return recent.length <= 20
}

/** What the browser says is on the table, cut to a sane size and shape. */
const str = (v: unknown, n = 60) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').slice(0, n) : ''), arr = (v: unknown, n: number) => (Array.isArray(v) ? v.slice(0, n) : []) as Record<string, unknown>[]
const tidy = (t: unknown): Table => {
  const o = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>
  return {
    items: arr(o.items, 40).filter(Boolean).map((i) => ({ id: str(i.id, 24), name: str(i.name), cm: str(i.cm, 30), g: Number(i.g) || 0 })),
    order: arr(o.order, 40).filter(Boolean).map((i) => ({ id: str(i.id, 24), qty: Number(i.qty) || 0 })),
    cartons: (arr(o.cartons, 20) as unknown[]).map((c) => str(c, 80)), parcel: str(o.parcel, 200), guide: str(o.guide, 200), mode: o.mode === 'air' ? 'air' : 'surface',
  }
}

const sentences = /[^.!?।॥]*(?:\d\.\d[^.!?।॥]*)*[.!?।॥]+(?=\s|$)/
