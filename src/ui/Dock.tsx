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

function Caption() {
  const { phase, you, youDone, dabba, note, lang, mic } = useTalk()
  const guide = useView((s) => s.guide)
  const warn = mic === 'denied' || mic === 'failed' || mic === 'resting' ? NOTES[mic] : note && note !== 'ignored' ? NOTES[note] : ''
  const line = dabba || you
  if (warn) return <p className="caption note" role="status">{warn}</p>
  if (line) return <p className={`caption ${dabba ? 'dabba' : 'you'} ${phase}`} lang={lang} aria-live="polite"><span>{line}{!dabba && !youDone && <i />}</span></p>
  if (guide) return <p className="caption you thinking" />
  if (mic === 'on') return <p className="caption you" lang={lang}>{note === 'ignored' ? 'Didn’t sound like it was for me. Still listening.' : 'Listening. Any language is fine.'}</p>
  return (
    <div className="try">
      <label><span>Try saying it in</span>
        <select value={lang} onChange={(e) => { if (isLang(e.target.value)) setLang(e.target.value) }}>
          {Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
        </select>
      </label>
      <div lang={lang}>{PHRASES[lang].map((p) => <button key={p} onClick={() => void ask(p)}>{p}</button>)}</div>
      <Snap className="photo-tip"><Camera /><span>Or show it a photo, with a ₹500 note beside it for scale</span></Snap>
    </div>
  )
}

/** The whole job on one strip of packing tape. Drag it like a film. */
function Tape() {
  const { steps, t, d, at, playing, guide } = useView()
  const products = useShop((s) => s.products), packed = useShop((s) => !!s.sol?.best)
  const n = steps.length
  if (!n || !packed) return null
  const name = (i: number) => { const s = steps[i]!; return { carton: 'Box', item: products.find((p) => p.id === s.productId)?.name ?? 'Item', clash: 'Doesn’t fit', look: 'Air inside', cut: 'Cut', close: 'Close', label: 'Label' }[s.id] }
  // Every step gets the same width on the strip, however long it takes on the table.
  const edge = (i: number) => (i <= 0 ? 0 : i >= n ? d : steps[i]!.at)
  const where = at + Math.min(1, Math.max(0, (t - edge(at)) / Math.max(0.01, edge(at + 1) - edge(at))))
  const when = (u: number) => { const i = Math.min(n - 1, Math.floor(u)); return edge(i) + (edge(i + 1) - edge(i)) * (u - i) }
  return (
    <div className="tape">
      <button className="icon" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause /> : <Play />}</button>
      <div className="strip" style={{ '--p': `${(where / n) * 100}%` } as React.CSSProperties}>
        <div className="names">{steps.map((s, i) => <span key={i} className={`${i === at ? 'now' : ''} ${s.id === 'clash' ? 'bad' : ''}`}><b>{name(i)}</b></span>)}</div>
        <input type="range" min={0} max={n} step={0.005} value={where} onChange={(e) => seek(when(+e.target.value))} aria-label="Packing steps" aria-valuetext={name(at)} />
      </div>
      {guide && <span className="of">{guide.i + 1} of {n}</span>}
    </div>
  )
}

export function Dock() {
  const { mic, phase } = useTalk()
  const guide = useView((s) => s.guide), has = useShop((s) => !!s.sol?.best)
  const [text, setText] = useState('')
  const on = mic === 'on' || mic === 'opening'
  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) { void ask(text); setText('') } }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input:not([type=range]),select,textarea')) return
      const inGuide = !!useView.getState().guide
      if (e.code === 'Space' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); if (inGuide) step(1); else if (useTalk.getState().mic === 'on') endMic(); else void startMic() }
      else if (inGuide && e.code === 'ArrowRight') step(1)
      else if (inGuide && e.code === 'ArrowLeft') step(-1)
    }
    addEventListener('keydown', key); return () => removeEventListener('keydown', key)
  }, [])
  return (
    <section className="dock" aria-label="Talk to Dabba">
      <Caption />
      <Tape />
      <div className="row">
        <button className={`talk ${on ? 'on' : ''} ${phase}`} onClick={() => (on ? endMic() : void startMic())} aria-pressed={on}>
          <Mic /><span>{mic === 'opening' ? 'Opening' : !on ? 'Talk' : phase === 'hearing' ? 'Hearing you' : phase === 'thinking' ? 'One second' : phase === 'talking' ? 'Dabba' : 'Listening'}</span>{on && <Wave />}
        </button>
        <form onSubmit={submit}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="or type it" aria-label="Type to Dabba" maxLength={300} enterKeyHint="send" /><Snap className="icon cam"><Camera /><span className="hide">Measure from a photo</span></Snap></form>
        {guide ? <button className="solid" onClick={() => step(1)}>{guide.i + 1 >= useView.getState().steps.length ? 'Finish' : 'Next step'}</button> : <button className="solid" disabled={!has} onClick={() => void startGuide()}>Pack with me</button>}
      </div>
    </section>
  )
}
