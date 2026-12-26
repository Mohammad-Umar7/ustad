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
