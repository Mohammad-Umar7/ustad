import { type FormEvent, useEffect, useRef, useState } from 'react'
import { isLang, LANGS } from '../shared/wire'
import { seek, startGuide, step, toggle, useView } from '../state/show'
import { useShop } from '../state/shop'
import { ask, endMic, levels, setLang, startMic, useTalk } from '../voice/line'
import { Camera, Mic, Pause, Play } from './icons'
import { Snap } from './Photo'
import { PHRASES } from './phrases'

const NOTES = {
  denied: 'The microphone is blocked. Allow it in the address bar, or type below.',
  failed: 'The voice line dropped. Tap Talk to try again.',
  resting: 'It went quiet, so the microphone is off. Tap Talk when you need it.',
  busy: 'Too many people talking to Dabba right now. Try again in a few seconds.',
  offline: 'Voice is offline. Everything still works by tapping.',
  limit: 'That’s a long session. Reload the page to keep talking.',
} as const
