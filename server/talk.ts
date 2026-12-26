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

export function talk(ws: WebSocket, req: IncomingMessage) {
  const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0]!
  const send = (m: Down) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)) }
  if (!hasKey()) { send({ t: 'sorry', id: 0, why: 'offline' }); ws.close(); return }
  ws.on('error', () => ws.terminate())
  if (!sameSite(req)) { ws.close(1008); return }
  if (!allowed(ip)) { send({ t: 'sorry', id: 0, why: 'busy' }); ws.close(); return }

  let table: Table = { items: [], order: [], cartons: [], parcel: '', guide: '', mode: 'surface' }
  let lang: Lang = 'hi'
  let ear: Ear | null = null
  let turn = 1_000_000 // spoken turns get their own number range, typed ones come from the page
  let turns = 0, work = 0
  let last = ''
  let speaking: AbortController | null = null
  let hearing = ''

  const hush = () => { speaking?.abort(); speaking = null; ear?.strict(false) }

  async function understand(id: number, text: string, heardLang: string, spoken: boolean) {
    const t0 = performance.now()
    if (++turns > MAX_TURNS) { send({ t: 'sorry', id, why: 'limit' }); return }
    const now = quick(text, !!table.guide)
    if (now && text.length < 32) { send({ t: 'do', id, moves: [now], lang, ms: Math.round(performance.now() - t0) }); return }
    try {
      const [raw, ours] = await Promise.all([
        chat(hearTurns(table, text), { maxTokens: 140, stop: ['end'] }),
        spoken ? meantForDabba(text, last).catch(() => 1) : 1,
      ])
      const got = parseMoves(raw, new Set(table.items.map((i) => i.id)), new Set(table.cartons.map((c) => c.split(' ')[0]!)))
      const only = got[0]?.op
      const idle = !only || only === 'none' || only === 'chat' || only === 'ask'
      // The counter is a noisy place. Side talk moves nothing and says nothing.
      if (spoken && (ours < 0.06 || (idle && ours < 0.35) || !only || only === 'none')) { send({ t: 'ignored', id }); return }
      const said = langOf(text, heardLang)
      if (isLang(said)) lang = said
      send({ t: 'do', id, moves: got, lang, ms: Math.round(performance.now() - t0) })
    } catch { send({ t: 'sorry', id, why: 'busy' }) }
  }

  /** Speaks sentences in order; the next one is already being made while this one plays. */
  function mouth(id: number, l: Lang, stop: AbortController) {
    let chain = Promise.resolve(), any = false
    const head = Buffer.alloc(4); head.writeUInt32LE(id)
    return {
      say(text: string) {
        if (!any) { any = true; ear?.strict(true) }
        const audio = voice(text, l, stop.signal)
        audio.catch(() => {})
        chain = chain.then(async () => {
          if (stop.signal.aborted) return
          send({ t: 'line', id, text })
          let odd: Buffer = Buffer.alloc(0)
          for await (const part of await audio) {
            if (stop.signal.aborted) return
            const b = Buffer.concat([odd, part]), even = b.length & ~1
            odd = b.subarray(even)
            if (even) ws.send(Buffer.concat([head, b.subarray(0, even)]))
          }
        }).catch(() => {})
      },
      done: () => chain.then(() => { if (!stop.signal.aborted) send({ t: 'said', id }); if (speaking === stop) speaking = null }),
    }
  }

  async function reply(id: number, said: string, facts: Record<string, unknown>, l: Lang) {
    hush()
    const stop = (speaking = new AbortController()), m = mouth(id, l, stop)
    const backup = typeof facts.plain === 'string' ? facts.plain : ''
    let buf = '', spoken = ''
    const take = (s: string) => {
      const line = s.replace(/[*_`"#]/g, '').trim()
      if (!line) return true
      // A price Dabba made up is worse than silence.
      if (invented(line, facts).length || !inScript(line, l)) return false
      spoken += `${line} `; m.say(line); return true
    }
    try {
      for await (const bit of chatStream(speakTurns(l, said, facts), { maxTokens: 120, temperature: 0.3, signal: stop.signal })) {
        buf += bit
        let hit: RegExpMatchArray | null
        while ((hit = buf.match(sentences)) && hit.index === 0 && buf.length > hit[0].length) { const s = hit[0]; buf = buf.slice(s.length); if (!take(s)) { buf = ''; throw new Error('made up') } }
      }
      if (!take(buf)) throw new Error('made up')
    } catch {
      if (!stop.signal.aborted && !spoken) {
        const again = (await chat(speakTurns(l, said, facts), { maxTokens: 120, temperature: 0, signal: stop.signal }).catch(() => '')).trim()
        if (!again || !take(again)) { if (backup) { spoken = backup; m.say(backup) } }
      }
    }
    last = spoken.trim()
    await m.done()
  }

  async function steps(id: number, list: Record<string, unknown>[], l: Lang) {
    const plain = list.map((s) => String(s.plain ?? '')), facts = list.map(({ plain: _p, ...s }) => s)
    const lines: (string | null)[] = list.map(() => null)
    // A line that slips into another language or makes up a number is asked for once more, then said plainly.
    for (let go = 0; go < 2 && lines.includes(null); go++) try {
      const raw = await chat(guideTurns(l, facts), {
        maxTokens: 110 * list.length + 60, temperature: go * 0.4,
        schema: { name: 'lines', schema: { type: 'object', additionalProperties: false, required: ['lines'], properties: { lines: { type: 'array', items: { type: 'string' }, minItems: list.length, maxItems: list.length } } } },
      })
      const got = (JSON.parse(raw) as { lines: string[] }).lines
      if (inStep(got, facts)) got.forEach((x, i) => { if (!lines[i] && x.trim() && !invented(x, facts[i]).length && inScript(x, l)) lines[i] = x.trim() })
    } catch { /* the plain lines below still get them through it */ }
    send({ t: 'lines', id, lines: lines.map((x, i) => x ?? plain[i]!) })
  }

  const mic = (on: boolean) => {
    ear?.close(); ear = null
    if (!on) { send({ t: 'mic', state: 'off' }); return }
    const terms = ['Dabba', 'carton', 'gift box', 'free sample', 'courier', 'tape', 'next', ...table.items.map((i) => i.name)]
    const mine = (ear = new Ear([...new Set(terms)], {
      open: () => send({ t: 'mic', state: 'on' }),
      start: () => { hearing = ''; send({ t: 'voice', on: true }) },
      end: () => send({ t: 'voice', on: false }),
      partial: (text) => { hearing = text; send({ t: 'hearing', text }) },
      final: (text, l) => {
        const clean = text.trim()
        if (!clean || (clean.length < 2 && !hearing)) { send({ t: 'ignored', id: 0 }); return }
        const id = ++turn
        send({ t: 'heard', id, text: clean, lang: l.slice(0, 2) })
        run(id, understand(id, clean.slice(0, MAX_TEXT), l.slice(0, 2), true))
      },
      close: (failed) => { if (ear === mine) { ear = null; send({ t: 'mic', state: failed ? 'failed' : 'off' }) } },
    }))
  }

  const run = (id: number, job: Promise<unknown>) => { job.catch((e) => { console.warn('talk', String(e).slice(0, 200)); send({ t: 'sorry', id, why: 'busy' }) }) }
  const take = (m: Up) => {
    const id = Number(m && 'id' in m ? m.id : 0) || 0, tongue = (l: unknown) => (typeof l === 'string' && isLang(l) ? l : lang)
    if (m.t === 'hello' || m.t === 'table') { table = tidy(m.table); if (m.t === 'hello') lang = tongue(m.lang); return }
    if (m.t === 'hush') { hush(); return }
    if (m.t === 'mic') { mic(m.on === true); return }
    if (m.t === 'ask') { if (typeof m.text === 'string') run(id, understand(id, m.text.slice(0, MAX_TEXT), '', false)); return }
    if (++work > MAX_WORK) { send({ t: 'sorry', id, why: 'limit' }); return }
    if (m.t === 'facts') { if (m.facts && typeof m.facts === 'object' && JSON.stringify(m.facts).length < MAX_FACTS) run(id, reply(id, str(m.said, MAX_TEXT), m.facts, tongue(m.lang))) }
    else if (m.t === 'guide') { const list = arr(m.steps, 24).filter((x) => x && typeof x === 'object'); if (list.length && JSON.stringify(list).length < MAX_FACTS * 2) run(id, steps(id, list, tongue(m.lang))) }
    else if (m.t === 'say' && typeof m.text === 'string') { const text = m.text.slice(0, MAX_TEXT); hush(); const stop = (speaking = new AbortController()), v = mouth(id, tongue(m.lang), stop); last = text; v.say(text); run(id, v.done()) }
  }
  ws.on('message', (data, binary) => {
    if (binary) { const b = data as Buffer; if (b.length <= 16_000) ear?.push(b); return }
    // One odd message must never take the line down.
    try { take(JSON.parse(String(data)) as Up) } catch { /* not something this app sends */ }
  })
  ws.on('close', () => { hush(); ear?.close() })
}
