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

function Wave() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, N = 15, dpr = Math.min(2, devicePixelRatio), w = 74, h = 24
    c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr)
    const now = Array<number>(N).fill(0); let id = 0
    const draw = (t: number) => {
      id = requestAnimationFrame(draw)
      const phase = useTalk.getState().phase, v = levels(N)
      g.clearRect(0, 0, w, h); g.fillStyle = getComputedStyle(c).color
      for (let i = 0; i < N; i++) {
        const mid = 1 - Math.abs(i - (N - 1) / 2) / (N / 2) * 0.55
        const goal = phase === 'thinking' ? 0.16 + 0.2 * Math.max(0, Math.sin(t / 130 - i * 0.55)) : v[i]! * mid
        now[i]! += (goal - now[i]!) * (goal > now[i]! ? 0.45 : 0.16)
        const y = Math.max(2.5, now[i]! * h); g.fillRect(i * 5, (h - y) / 2, 2.5, y)
      }
    }
    id = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(id)
  }, [])
  return <canvas ref={ref} className="wave" aria-hidden="true" />
}
