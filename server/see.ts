/** Looks at one photo and points: what is it, where are its corners, where is the note next to it. No sizes. */
import { hasClaude, lookClosely } from './claude.js'
import { hasKey, post } from './sarvam.js'
import type { Seen } from '../src/shared/wire.js'

const ASK = `This photo shows ONE thing on a table. A flat reference should lie next to it: a ₹500 note, a card, or an A4 sheet.
Point at corners exactly. Every point is [x, y], 0..1000 across the width and 0..1000 down the height.

- name: plain English name of the thing, 1 to 3 words, like "Clay mug". Use the printed product name if there is one.
- kind: "carton" if it is an empty cardboard box for shipping, else "item".
- shape: "box" if it has a flat top with four corners (box, book, soap bar, packet), "round" if it is a mug, jar, bottle, bowl or anything else.
- grams: net weight printed on it in grams, or null. Never guess.
- fragile: true for glass, ceramic, or anything that breaks easily.
- ref: "500" for a 500 rupee note, "card" for a card, "a4" for a white sheet, "none" if there is nothing.
- refCorners: the reference's 4 corners, going around it. [] if none.
- top: for shape "box", the 4 corners of its top face, going around it clockwise, starting with the one lowest in the photo. For "round": [].
- base: for shape "box", the bottom corners you can see, where its upright edges meet the table. Usually 3: the left one, the one nearest the camera, the right one. Never a corner of the top. For "round": [].
- outline: [left, top, right, bottom] of the whole thing, handles included, shadow left out.
- body: [left, right] of its main body, without a handle or spout. Same as the outline if it has none.`

const pt = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['name', 'kind', 'shape', 'grams', 'fragile', 'ref', 'refCorners', 'top', 'base', 'outline', 'body'],
  properties: {
    name: { type: 'string' }, kind: { enum: ['item', 'carton'] }, shape: { enum: ['box', 'round'] },
    grams: { type: ['number', 'null'] }, fragile: { type: 'boolean' }, ref: { enum: ['500', 'card', 'a4', 'none'] },
    refCorners: { type: 'array', items: pt, maxItems: 4 }, top: { type: 'array', items: pt, maxItems: 4 },
    base: { type: 'array', items: pt, maxItems: 4 }, outline: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 },
    body: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
  },
}

const isPt = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && v >= -50 && v <= 1050)

type P = [number, number]
type Raw = Omit<Seen, 'foot'> & { base?: unknown }
/** Which bottom corner hangs under which top corner. The model is good at the points and bad at the pairing. */
export function pair(top: P[], base: P[], outline: Seen['outline']): (P | null)[] {
  if (top.length !== 4) return []
  const foot: (P | null)[] = [null, null, null, null], back = top.reduce((m, p, i) => (p[1] < top[m]![1] ? i : m), 0), front = top.reduce((m, p, i) => (p[1] > top[m]![1] ? i : m), 0)
  const near = base.filter((b) => top.every((t) => Math.hypot(t[0] - b[0], t[1] - b[1]) > 9))
    .flatMap((b) => top.map((t, i) => ({ b, i, dx: Math.abs(t[0] - b[0]) })).filter(({ i, dx }) => i !== back && dx < 60 && b[1] > top[i]![1] + 8)).sort((a, b) => a.dx - b.dx)
  const used = new Set<P>()
  for (const { b, i } of near) if (!foot[i] && !used.has(b)) { foot[i] = b; used.add(b) }
  // The lowest point of the outline is where the nearest corner stands.
  if (!foot[front]) foot[front] = [top[front]![0], outline[3]]
  return foot
}

async function ask(photo: string, temperature: number, signal?: AbortSignal): Promise<Raw> {
  const r = await post('/v2/chat/completions', {
    model: 'qwen38-27b', temperature, max_tokens: 900, reasoning_effort: 'none',
    response_format: { type: 'json_schema', json_schema: { name: 'seen', schema: SCHEMA, strict: true } },
    messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: photo } }, { type: 'text', text: ASK }] }],
  }, signal)
  if (!r.ok) throw new Error(`look ${r.status}`)
  const text = ((await r.json()) as { choices: { message: { content: string | null } }[] }).choices[0]?.message.content ?? ''
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Raw
}

export type Reader = 'sarvam' | 'claude'
/** Claude Opus 5.6 whenever its key is set, with Sarvam's own vision model behind it. PHOTO_READER=sarvam turns Opus off. */
export const readerNow = (): Reader | null => (process.env.PHOTO_READER !== 'sarvam' && hasClaude() ? 'claude' : hasKey() ? 'sarvam' : hasClaude() ? 'claude' : null)

export async function look(jpg: Buffer, signal?: AbortSignal, reader: Reader | null = readerNow()): Promise<Seen> {
  if (reader === 'claude') {
    try { return await lookClosely(jpg, signal) } catch (e) {
      if (signal?.aborted || !hasKey()) throw e
      console.warn('claude could not look, asking Sarvam', String(e).slice(0, 200))
    }
  }
  return glance(`data:image/jpeg;base64,${jpg.toString('base64')}`, signal)
}

async function glance(photo: string, signal?: AbortSignal): Promise<Seen> {
  // Now and then it misses the note, or stops halfway through its answer. A second look nearly always works.
  let o = await ask(photo, 0, signal).catch((e) => { if (signal?.aborted) throw e; return null })
  if (!o || o.ref === 'none' || o.refCorners?.length !== 4) o = (await ask(photo, 0.3, signal).catch((e) => { if (!o) throw e; return null })) ?? o!
  const four = (a: unknown) => (Array.isArray(a) && a.length === 4 && a.every(isPt) ? (a as [number, number][]) : [])
  const top = four(o.top), refCorners = four(o.refCorners)
  const outline = (Array.isArray(o.outline) && o.outline.length === 4 ? o.outline : [250, 250, 750, 750]) as Seen['outline']
  return {
    name: String(o.name).replace(/["\n]/g, '').slice(0, 32) || 'Item', kind: o.kind === 'carton' ? 'carton' : 'item', shape: o.shape === 'box' && top.length ? 'box' : 'round',
    grams: typeof o.grams === 'number' && o.grams > 0 && o.grams < 30_000 ? Math.round(o.grams) : null, fragile: !!o.fragile,
    ref: refCorners.length ? o.ref : 'none', refCorners, top, foot: pair(top, Array.isArray(o.base) ? o.base.filter(isPt) : [], outline), outline,
    body: Array.isArray(o.body) && o.body.length === 2 && o.body[1] > o.body[0] ? [Math.max(outline[0], o.body[0]), Math.min(outline[2], o.body[1])] : [outline[0], outline[2]],
  }
}
