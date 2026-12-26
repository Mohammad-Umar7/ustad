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

const BARE = new Set(['pack', 'next', 'back', 'repeat', 'stop', 'undo', 'compare', 'inside', 'close', 'turn', 'ask', 'chat', 'none'])
const num = (s: string | undefined, lo: number, hi: number) => {
  const n = Number(s)
  return s !== undefined && Number.isFinite(n) && n >= lo && n <= hi ? n : null
}

/** `known` is the list of item ids and `boxes` of box ids; a move about anything else is thrown away. */
export function parseMoves(text: string, known: Set<string>, boxes = new Set<string>()): Move[] {
  const moves: Move[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^[-*`\s]+|`+$/g, '')
    if (!line) continue
    const named = line.match(/^new\s+"([^"]{1,40})"\s+(.+)$/)
    if (named) {
      const [l, w, h, g, q] = named[2]!.split(/\s+/)
      const dims = [l, w, h].map((v) => num(v, 0.3, 120)), grams = num(g, 1, 30_000)
      if (dims.every((d) => d !== null) && grams !== null)
        moves.push({ op: 'new', name: named[1]!, l: dims[0]!, w: dims[1]!, h: dims[2]!, grams, qty: Math.round(num(q, 0, 60) ?? 1) })
      continue
    }
    const [op = '', a, b, c] = line.split(/\s+/)
    if (op === 'set' || op === 'add') {
      const qty = num(b, op === 'set' ? 0 : -60, 60)
      if (a && known.has(a) && qty !== null) moves.push({ op, item: a, qty: Math.round(qty) })
    } else if (op === 'clear') moves.push({ op })
    else if (op === 'rule') {
      if (a && known.has(a) && (b === 'nostack' || b === 'stack' || b === 'upright' || b === 'anyway')) moves.push({ op, item: a, rule: b })
    } else if (op === 'limit') { const g = num(a, 50, 50_000); if (g !== null || a === 'off') moves.push({ op, grams: g }) }
    else if (op === 'mode') { if (a === 'surface' || a === 'air') moves.push({ op, mode: a }) }
    else if (op === 'carton') { const d = [a, b, c].map((v) => num(v, 5, 120)); if (d.every((v) => v !== null)) moves.push({ op, l: d[0]!, w: d[1]!, h: d[2]! }) }
    else if (op === 'out') { if (a && boxes.has(a)) moves.push({ op, box: a }) }
    else if (op === 'free') moves.push({ op, item: a && known.has(a) ? a : null })
    else if (op === 'open' || op === 'show' || op === 'look') moves.push({ op: 'inside' })
    else if (BARE.has(op)) moves.push({ op } as Move)
  }
  // "Two boxes and a free sample" lists the sample; it does not also ask about it.
  if (moves.some((m) => m.op === 'set' && m.qty > 0)) for (let i = moves.length - 1; i >= 0; i--) { const f = moves[i]!; if (f.op !== 'free') continue; if (f.item && !moves.some((m) => m.op === 'set' && m.item === f.item)) moves[i] = { op: 'set', item: f.item, qty: 1 }; else moves.splice(i, 1) }
  // A question on top of a change is answered by showing the change.
  const doing = moves.some((m) => m.op !== 'ask' && m.op !== 'chat' && m.op !== 'none')
  return doing ? moves.filter((m) => m.op !== 'ask' && m.op !== 'chat' && m.op !== 'none') : moves.slice(0, 1)
}
