import { create } from 'zustand'
import { apply, type Outcome, tableFor, inBulk } from '../state/shop'
import { type Down, isLang, type Lang, MIC_RATE, type Up, VOICE_RATE } from '../shared/wire'
import type { Move } from '../shared/moves'
import { duck, foley, unlockSound } from '../stage/sound'

/** The live line: microphone up, moves and speech down. */

export type MicState = 'off' | 'opening' | 'on' | 'denied' | 'failed' | 'resting'
export type Phase = 'idle' | 'hearing' | 'thinking' | 'talking'
interface Talk { mic: MicState; phase: Phase; you: string; youDone: boolean; dabba: string; lang: Lang; ms: number; note: '' | 'busy' | 'offline' | 'limit' | 'ignored' }
const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem('dabba-lang')
export const useTalk = create<Talk>(() => ({ mic: 'off', phase: 'idle', you: '', youDone: true, dabba: '', lang: saved && isLang(saved) ? saved : 'hi', ms: 0, note: '' }))
const set = useTalk.setState, get = useTalk.getState

let ws: WebSocket | null = null
let opening: Promise<WebSocket> | null = null
let turn = 0 // the turn being answered; anything older is thrown away
let typed = 0
let heardAt = 0
let guideNote: () => string = () => ''
let onOutcome: (o: Outcome, lang: Lang) => boolean = () => false
const waitingLines = new Map<number, (lines: string[]) => void>()
let restTimer = 0

/** While something on screen is waiting for one spoken answer, it gets the sentence first. */
let catcher: ((text: string) => boolean) | null = null
export const catchWords = (f: typeof catcher) => { catcher = f }

/** Tells the line how to show an outcome. The handler returns true when it will do its own talking. */
export function wire(h: { note: () => string; show: (o: Outcome, lang: Lang) => boolean }) { guideNote = h.note; onOutcome = h.show }

const url = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`

function open(): Promise<WebSocket> {
  if (ws?.readyState === WebSocket.OPEN) return Promise.resolve(ws)
  opening ??= new Promise<WebSocket>((ok, no) => {
    const s = new WebSocket(url()); s.binaryType = 'arraybuffer'
    const t = setTimeout(() => { s.close(); no(new Error('slow')) }, 6000)
    s.onopen = () => { clearTimeout(t); ws = s; s.send(JSON.stringify({ t: 'hello', table: tableFor(guideNote()), lang: get().lang } satisfies Up)); ok(s) }
    s.onerror = () => { clearTimeout(t); no(new Error('offline')) }
    s.onclose = () => { clearTimeout(t); no(new Error('closed')); if (ws === s) dropped() }
    s.onmessage = (e) => (typeof e.data === 'string' ? hear(JSON.parse(e.data) as Down) : speak(e.data as ArrayBuffer))
  }).finally(() => { opening = null })
  return opening
}
const send = async (m: Up) => { const s = await open(); s.send(JSON.stringify(m)) }

/** Hosts close long-lived lines now and then. If the mic was on, pick up where we were. */
let retries = 0
function dropped() {
  ws = null
  if (get().mic === 'on' && retries < 4) { retries++; setTimeout(() => { if (get().mic === 'on') send({ t: 'mic', on: true }).catch(() => { stopMic(); set({ mic: 'failed' }) }) }, 250 * 2 ** retries) }
  else if (get().phase === 'thinking') set({ phase: 'idle', note: 'offline' })
}

/** Whatever goes wrong upstream, nobody is left staring at a thinking line. */
let patience = 0
useTalk.subscribe((s, was) => {
  if (s.phase === was.phase) return
  clearTimeout(patience)
  if (s.phase === 'thinking') patience = window.setTimeout(() => { if (get().phase === 'thinking') set({ phase: 'idle', note: 'busy' }) }, 14_000)
})

export const tellTable = () => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'table', table: tableFor(guideNote()) } satisfies Up)) }
export function setLang(lang: Lang) { localStorage.setItem('dabba-lang', lang); set({ lang }) }

// ── words coming down ───────────────────────────────────────────────────────

function hear(m: Down) {
  switch (m.t) {
    case 'mic': if (m.state === 'on' && get().mic !== 'opening' && get().mic !== 'on') ws?.send('{"t":"mic","on":false}'); else if (m.state === 'on') { retries = 0; set({ mic: 'on', note: '' }); rest() } else if (m.state === 'failed') { stopMic(); set({ mic: 'failed' }) } else if (get().mic === 'on') dropped(); break
    case 'voice':
      if (m.on) { rest(); if (talking()) dim(true); else set({ phase: 'hearing', you: '', youDone: false, note: '' }) }
      else if (get().phase === 'hearing' && !get().you) set({ phase: 'idle', youDone: true })
      break
    case 'hearing': {
      // Two real words over the top of Dabba means "let me speak".
      if (talking()) { if (m.text.trim().split(/\s+/).length < 2) break; hush() }
      set({ phase: 'hearing', you: m.text, youDone: false, dabba: '' }); break
    }
    case 'heard': hush(); turn = m.id; heardAt = performance.now(); set({ you: m.text, youDone: true, phase: 'thinking', dabba: '', note: '' }); if (catcher?.(m.text)) { turn = -1; if (get().phase === 'thinking') set({ phase: 'idle' }) } break
    case 'ignored': dim(false); if (!talking()) set({ phase: 'idle', note: m.id ? 'ignored' : '', youDone: true }); break
    case 'do': {
      if (m.id !== turn) break
      if (isLang(m.lang)) setLang(m.lang)
      set({ ms: Math.round(performance.now() - heardAt) })
      act(m.id, m.moves, get().you, get().lang); break
    }
    case 'line': if (m.id === turn) set((s) => ({ dabba: s.dabba ? `${s.dabba} ${m.text}` : m.text })); break
    case 'lines': waitingLines.get(m.id)?.(m.lines); waitingLines.delete(m.id); break
    case 'said': if (m.id === turn) finish(); break
    case 'sorry': if (m.why === 'offline' || m.id === turn || m.id === 0) set({ phase: 'idle', note: m.why }); if (m.id === 0) { stopMic(); set({ mic: 'off' }) } break
  }
}

function act(id: number, moves: Parameters<typeof apply>[0], said: string, lang: Lang) {
  const out = apply(moves, lang)
  if ('answer' in out.facts) Object.assign(out.facts, inBulk(said))
  if (moves[0]?.op === 'stop') { set({ phase: 'idle' }); onOutcome(out, lang); return }
  const handled = onOutcome(out, lang)
  tellTable()
  if (!handled) void send({ t: 'facts', id, said, facts: out.facts, lang })
  else if (get().phase === 'thinking') set({ phase: 'idle' })
}

/** The keyboard does everything the voice does. */
export async function ask(text: string) {
  const clean = text.trim(); if (!clean) return
  unlockSound(); player(); hush(); turn = ++typed; heardAt = performance.now()
  set({ you: clean, youDone: true, dabba: '', phase: 'thinking', note: '' })
  try { await send({ t: 'ask', id: turn, text: clean }) } catch { set({ phase: 'idle', note: 'offline' }) }
}

/** Do something as if it had been said, and let Dabba answer out loud. */
export function doAloud(moves: Move[], said: string) { player(); hush(); turn = ++typed; set({ phase: 'thinking', dabba: '', note: '' }); act(turn, moves, said, get().lang) }

/** Speak a line that is already written. Used step by step while packing. */
export async function say(text: string, lang: Lang) {
  hush(); turn = ++typed; set({ dabba: '', phase: 'talking', note: '' })
  try { await send({ t: 'say', id: turn, text, lang }) } catch { set({ dabba: text, phase: 'idle' }) }
}
export async function writeSteps(steps: Record<string, unknown>[], lang: Lang): Promise<string[]> {
  const plain = steps.map((s) => String(s.plain ?? '')), id = ++typed
  return new Promise((ok) => {
    const t = setTimeout(() => { waitingLines.delete(id); ok(plain) }, 6000)
    waitingLines.set(id, (l) => { clearTimeout(t); ok(l) })
    send({ t: 'guide', id, steps, lang }).catch(() => { clearTimeout(t); waitingLines.delete(id); ok(plain) })
  })
}

// ── Dabba's voice ───────────────────────────────────────────────────────────

let out: GainNode | null = null, tap: AnalyserNode | null = null
let until = 0
let playing: AudioBufferSourceNode[] = []
let doneTimer = 0
function player() {
  const ctx = unlockSound()
  if (!out) { out = ctx.createGain(); tap = ctx.createAnalyser(); tap.fftSize = 256; tap.smoothingTimeConstant = 0.72; out.connect(tap); tap.connect(ctx.destination) }
  return ctx
}
// Wake the speaker on the first touch or key, so the first reply does not have to wait for it.
for (const e of ['pointerdown', 'keydown'] as const) window.addEventListener(e, () => { player() }, { once: true })
const talking = () => !!out && until > unlockSound().currentTime + 0.02
const dim = (on: boolean) => { if (out) out.gain.setTargetAtTime(on ? 0.22 : 1, unlockSound().currentTime, 0.05) }

function speak(data: ArrayBuffer) {
  const id = new DataView(data).getUint32(0, true)
  if (id !== turn) return
  const ctx = player(), pcm = new Int16Array(data.slice(4))
  if (!pcm.length) return
  const buf = ctx.createBuffer(1, pcm.length, VOICE_RATE), ch = buf.getChannelData(0)
  for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i]! / 32768
  const src = ctx.createBufferSource(); src.buffer = buf; src.connect(out!)
  // Not "<": before the sound card wakes, its clock stands at exactly zero.
  if (until <= ctx.currentTime) { until = ctx.currentTime + 0.06; duck(true); out!.gain.cancelScheduledValues(0); out!.gain.setValueAtTime(1, ctx.currentTime); set({ phase: 'talking' }) }
  src.start(until); until += buf.duration
  playing.push(src); src.onended = () => { playing = playing.filter((s) => s !== src) }
}
function finish(giveUp = Infinity) {
  clearTimeout(doneTimer)
  const left = out ? Math.max(0, until - unlockSound().currentTime) * 1000 : 0, now = performance.now()
  const mine = turn, latest = Math.min(giveUp, now + left + 4000)
  doneTimer = window.setTimeout(() => {
    if (mine !== turn) return
    // The sound card can be slow to start. Wait for the words themselves, not for the time they should have taken.
    if (out && until > unlockSound().currentTime + 0.05 && performance.now() < latest) { finish(latest); return }
    // The ear was made harder to interrupt while Dabba spoke. Now it can listen closely again.
    if (ws?.readyState === WebSocket.OPEN) ws.send('{"t":"hush"}')
    if (get().phase !== 'hearing') { duck(false); set({ phase: 'idle' }); rest() }
  }, Math.min(left, latest - now) + 60)
}
/** Stops mid-word. */
export function hush() {
  clearTimeout(doneTimer)
  const was = talking()
  for (const s of playing) { try { s.stop() } catch { /* already over */ } }
  playing = []; until = 0; duck(false); dim(false)
  if (was || get().phase === 'talking') { turn = -1; if (ws?.readyState === WebSocket.OPEN) ws.send('{"t":"hush"}'); if (get().phase === 'talking') set({ phase: 'idle' }) }
}

/** The table was changed by hand: whatever Dabba was about to do or say is about something that is gone. */
export function drop() {
  hush(); turn = -1
  if (ws?.readyState === WebSocket.OPEN) ws.send('{"t":"hush"}')
  if (get().phase === 'thinking') set({ phase: 'idle' })
}

// ── the microphone ──────────────────────────────────────────────────────────

const WORKLET = `registerProcessor('to16k', class extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / ${MIC_RATE}; this.at = 0; this.sum = 0; this.n = 0; this.out = new Int16Array(640); this.k = 0 }
  process([input]) {
    const x = input[0]; if (!x) return true
    for (let i = 0; i < x.length; i++) {
      this.sum += x[i]; this.n++; this.at++
      if (this.at >= this.step) {
        this.at -= this.step; const v = Math.max(-1, Math.min(1, this.sum / this.n)); this.sum = 0; this.n = 0
        this.out[this.k++] = v * 32767
        if (this.k === 640) { this.port.postMessage(this.out.buffer, [this.out.buffer]); this.out = new Int16Array(640); this.k = 0 }
      }
    }
    return true
  }
})`
let stream: MediaStream | null = null
let node: AudioWorkletNode | null = null
let source: MediaStreamAudioSourceNode | null = null
let ear: AnalyserNode | null = null
let loaded = false
let opens = 0

export async function startMic() {
  if (get().mic === 'on' || get().mic === 'opening') return
  set({ mic: 'opening', note: '', you: '', dabba: '' }); retries = 0
  const ctx = player(), mine = ++opens
  try {
    const got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
    // Tapped again while the browser was still asking: they changed their mind.
    if (mine !== opens) { got.getTracks().forEach((t) => t.stop()); return }
    stream = got
  } catch { if (mine === opens) set({ mic: 'denied' }); return }
  try {
    if (!loaded) { const u = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u); loaded = true }
    if (mine !== opens) return
    await send({ t: 'mic', on: true })
    if (mine !== opens) return
    source = ctx.createMediaStreamSource(stream); ear = ctx.createAnalyser(); ear.fftSize = 256; ear.smoothingTimeConstant = 0.6
    node = new AudioWorkletNode(ctx, 'to16k', { numberOfOutputs: 0 })
    node.port.onmessage = (e) => { if (ws?.readyState === WebSocket.OPEN && ws.bufferedAmount < 200_000) ws.send(e.data as ArrayBuffer) }
    source.connect(ear); source.connect(node)
    foley('tick')
  } catch (e) { if (mine !== opens) return; console.warn('mic', e); stopMic(); set({ mic: 'failed' }) }
}
function stopMic() {
  opens++
  clearTimeout(restTimer)
  node?.port.close(); node?.disconnect(); source?.disconnect(); stream?.getTracks().forEach((t) => t.stop())
  node = null; source = null; stream = null; ear = null
}
export function endMic(state: MicState = 'off') {
  stopMic(); if (ws?.readyState === WebSocket.OPEN) ws.send('{"t":"mic","on":false}')
  set({ mic: state, ...(get().phase === 'hearing' ? { phase: 'idle' as const, youDone: true } : {}) })
}
/** Nobody has spoken for a while: let the microphone go instead of listening to an empty room. */
function rest() { clearTimeout(restTimer); if (get().mic === 'on') restTimer = window.setTimeout(() => endMic('resting'), 90_000) }

const bins = new Uint8Array(128)
/** Loudness across the voice range, 0 to 1, from whoever is speaking. */
export function levels(n: number): number[] {
  const a = get().phase === 'talking' ? tap : ear
  if (!a) return Array<number>(n).fill(0)
  a.getByteFrequencyData(bins)
  const width = (a.context.sampleRate / 2) / 128, lo = Math.round(120 / width), hi = Math.round(3800 / width)
  return Array.from({ length: n }, (_, i) => { const p = lo + ((hi - lo) * i) / n; return Math.min(1, ((bins[Math.floor(p)]! + bins[Math.ceil(p)]!) / 2 / 255) * 1.35) })
}
