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
