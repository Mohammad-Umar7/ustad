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
