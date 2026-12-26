import { type PointerEvent as RPointer, useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import type { Product } from '../engine/types'
import { type Found, type Marks, measure, nudge, type Pt } from '../measure/measure'
import type { Reading } from '../measure/read'
import { toPhoto } from '../measure/read'
import { sizeUp } from '../measure/size-up'
import { skin } from '../measure/skin'
import { gramsIn, type Move } from '../shared/moves'
import type { Seen } from '../shared/wire'
import { doMoves } from '../state/show'
import { apply } from '../state/shop'
import { catchWords, doAloud, say, useTalk } from '../voice/line'
import { Camera, Cross } from './icons'
import { WEIGH } from './phrases'

/** Show Dabba a photo: it finds the corners, geometry finds the size, and every corner can be corrected by hand. */

type Kind = 'item' | 'carton'
interface Shot { file: Blob | null; kind: Kind | null }
const useShot = create<Shot>(() => ({ file: null, kind: null }))
export const openPhoto = (file: Blob, kind: Kind | null = null) => { if (file.type.startsWith('image/')) useShot.setState({ file, kind }) }

/** A button that opens the camera on a phone and the file picker on a computer. */
export function Snap({ kind = null, className, children }: { kind?: Kind | null; className: string; children: React.ReactNode }) {
  return (
    <label className={className}>
      <input type="file" className="hide" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) openPhoto(f, kind) }} />
      {children}
    </label>
  )
}

const LONG = 1280
const open = (file: Blob) => createImageBitmap(file, { imageOrientation: 'from-image' })
/** A piece of the photo, given in shares of its width and height, no longer than LONG. */
function piece(bmp: ImageBitmap, [x, y, w, h]: [number, number, number, number] = [0, 0, 1, 1]) {
  const pw = w * bmp.width, ph = h * bmp.height, s = Math.min(1, LONG / Math.max(pw, ph)), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(pw * s)); c.height = Math.max(1, Math.round(ph * s))
  c.getContext('2d', { willReadFrequently: true })!.drawImage(bmp, x * bmp.width, y * bmp.height, pw, ph, 0, 0, c.width, c.height)
  return c
}
const jpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no jpeg'))), 'image/jpeg', 0.86))
function look(jpg: Blob, signal: AbortSignal): Promise<Seen>
function look(jpg: Blob, signal: AbortSignal, quick: true): Promise<Seen | null>
async function look(jpg: Blob, signal: AbortSignal, quick?: true): Promise<Seen | null> {
  const r = await fetch(`/api/see${quick ? '?quick' : ''}`, { method: 'POST', body: jpg, headers: { 'content-type': 'image/jpeg' }, signal })
  if (!r.ok) throw new Error(String(r.status))
  return r.status === 204 ? null : ((await r.json()) as Seen)
}

type State = 'reading' | 'ready' | 'noscale' | 'cut' | 'failed' | 'broken'
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0]] as const
const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const cm = (mm: number) => (Math.round(mm) / 10).toString()

export function Photo() {
  const { file, kind: asked } = useShot()
  return file ? <Sheet key={(file as File).name + file.size} file={file} asked={asked} /> : null
}

function Sheet({ file, asked }: { file: Blob; asked: Kind | null }) {
  const box = useRef<HTMLDialogElement>(null), grams = useRef<HTMLInputElement>(null), pic = useRef<HTMLDivElement>(null)
  const [photo, setPhoto] = useState<{ c: HTMLCanvasElement; url: string } | null>(null)
  const [state, setState] = useState<State>('reading')
  const [seen, setSeen] = useState<Seen | null>(null)
  const [marks, setMarks] = useState<Marks | null>(null)
  const [found, setFound] = useState<Found | null>(null)
  const [touched, setTouched] = useState(false)
  const [backed, setBacked] = useState(false)
  const [near, setCloser] = useState(false)
  // A quick outline is already on screen while the careful look is still going on.
  const [checking, setChecking] = useState(false)
  const [go, setGo] = useState<{ said: string } | null>(null)
  const hands = useRef({ size: false, name: false, kind: false, fragile: false })
  const [loupe, setLoupe] = useState<Pt | null>(null)
  const [f, setF] = useState({ kind: asked ?? 'item' as Kind, name: '', l: '', w: '', h: '', g: '', fragile: false })
  const put = (v: Partial<typeof f>) => setF((o) => ({ ...o, ...v }))
  const close = () => useShot.setState({ file: null, kind: null })

  const show = (r: Found) => { setFound(r); put({ l: cm(r.size.l), w: cm(r.size.w), h: cm(r.size.h) }) }

  useEffect(() => { box.current?.showModal(); box.current?.focus() }, [])
  useEffect(() => {
    const stop = new AbortController(); let url = ''
    void (async () => {
      let bmp: ImageBitmap, c: HTMLCanvasElement, jpg: Blob
      try { bmp = await open(file); c = piece(bmp); jpg = await jpeg(c) } catch { if (!stop.signal.aborted) setState('broken'); return }
      if (stop.signal.aborted) { bmp.close(); return }
      url = URL.createObjectURL(jpg); setPhoto({ c, url })
      const use = (s: Seen, got: Reading) => {
        const h = hands.current; setSeen(s)
        setF((o) => ({ ...o, ...(h.kind ? {} : { kind: asked ?? s.kind }), ...(h.name ? {} : { name: s.name[0]!.toUpperCase() + s.name.slice(1) }), ...(h.fragile ? {} : { fragile: s.fragile }), g: o.g || (s.grams ? String(s.grams) : '') }))
        // Once the seller has moved a corner or typed a size, theirs stands.
        if (!h.size) { setMarks(got.marks); setBacked(got.sure); show(got.found) }
        setState('ready')
      }
      try {
        const { width: w, height: h } = c, px = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h)
        const { seen: s, got, cut } = await sizeUp(px, {
          careful: async (p) => look(p ? await jpeg(piece(bmp, [p[0] / w, p[1] / h, p[2] / w, p[3] / h])) : jpg, stop.signal),
          quick: () => look(jpg, stop.signal, true),
        }, { quick: (s, r) => { if (!stop.signal.aborted) { setChecking(true); use(s, r) } }, closer: () => setCloser(true) })
        if (stop.signal.aborted) return
        setChecking(false)
        if (got) use(s, got)
        else { setSeen(s); put({ kind: asked ?? s.kind, name: s.name[0]!.toUpperCase() + s.name.slice(1), g: s.grams ? String(s.grams) : '', fragile: s.fragile }); setMarks(null); setFound(null); setState(cut ? 'cut' : 'noscale') }
      } catch { if (!stop.signal.aborted) { setChecking(false); setState('failed') } } finally { bmp.close() }
    })()
    return () => { stop.abort(); if (url) URL.revokeObjectURL(url) }
  }, [file, asked])

  const sure = touched || backed
  const moves = (g = +f.g): Move[] => {
    const [l, w, h] = [+f.l, +f.w, +f.h]
    if (f.kind === 'carton') return [{ op: 'carton', l, w, h }]
    const round = seen?.shape === 'round', also: Partial<Product> = { look: round ? 'round' : 'photo', pad: f.fragile ? 8 : 0, noStack: f.fragile, upright: round || f.fragile }
    if (found && photo) also.skin = skin(photo.c, found, round); else also.look = 'plain'
    return [{ op: 'new', name: f.name.trim() || 'Item', l, w, h, grams: g, qty: 1, also }]
  }

  // With the microphone on, the weight can simply be said.
  const asks = state === 'ready' && f.kind === 'item' && !f.g
  useEffect(() => {
    if (!asks) return
    const { mic, lang } = useTalk.getState()
    if (mic === 'on') void say(WEIGH[lang], lang)
    else if (matchMedia('(pointer: fine)').matches) grams.current?.focus()
    catchWords((text) => {
      const g = gramsIn(text); if (!g) return false
      put({ g: String(g) })
      setGo({ said: text })
      return true
    })
    return () => catchWords(null)
  }, [asks])

  // Added while the corners were still being checked: it goes in as soon as they are.
  useEffect(() => {
    if (!go || checking) return
    setGo(null)
    if (!sure) return
    const m = moves(); close()
    if (go.said) setTimeout(() => doAloud(m, go.said)); else doMoves(() => apply(m, useTalk.getState().lang))
  }, [go, checking])

  const drag = (set: 'ref' | 'top' | 'foot', i: number) => (e: RPointer<HTMLButtonElement>) => {
    const el = e.currentTarget, r = pic.current!.getBoundingClientRect(), c = photo!.c, long = Math.max(c.width, c.height)
    const from = [e.clientX, e.clientY] as const, start = marks![set][i]!, k = c.width / r.width / long
    e.preventDefault(); el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true })
    let next = start, id = 0
    const move = (v: PointerEvent) => {
      next = [start[0] + (v.clientX - from[0]) * k, start[1] + (v.clientY - from[1]) * k]
      if (!id) id = requestAnimationFrame(() => { id = 0; setLoupe(next); shift(set, i, next) })
    }
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); if (id) { cancelAnimationFrame(id); id = 0; shift(set, i, next) } setLoupe(null) }
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); setLoupe(start)
  }
  const held = useRef<{ marks: Marks | null; found: Found | null }>({ marks: null, found: null }); held.current = { marks, found }
  const shift = (set: 'ref' | 'top' | 'foot', i: number, to: Pt) => {
    const m = held.current.marks!, now: Marks = { ...m, [set]: m[set].map((p, j) => (j === i ? to : p)) }, r = held.current.found ? nudge(now, held.current.found) : measure(now)
    held.current = { marks: now, found: r ?? held.current.found }
    hands.current.size = true; setMarks(now); setTouched(true); if (r) show(r)
  }
  const keys = (set: 'ref' | 'top' | 'foot', i: number) => (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!by) return
    e.preventDefault(); const p = marks![set][i]!; shift(set, i, [p[0] + by[0]! * 0.0015, p[1] + by[1]! * 0.0015])
  }

  const c = photo?.c, heart = found && mid(mid(found.top[0]!, found.top[2]!), mid(found.foot[0]!, found.foot[2]!))
  // Tags sit just outside the thing, clear of the corners you grab.
  const out = (p: Pt) => { const dx = p[0] - heart![0], dy = p[1] - heart![1], n = Math.hypot(dx, dy) || 1; return { ...pc(p), '--x': `${(dx / n) * 40}px`, '--y': `${(dy / n) * 24}px` } as React.CSSProperties }
  const px = (p: Pt) => toPhoto(p, c!.width, c!.height), pc = (p: Pt) => { const [x, y] = px(p); return { left: `${(x / c!.width) * 100}%`, top: `${(y / c!.height) * 100}%` } }
  const d = (...ps: Pt[]) => ps.map((p, i) => `${i ? 'L' : 'M'}${px(p).map((v) => v.toFixed(1)).join(' ')}`).join('')
  // Measure along the lower edges you can actually see.
  const low = found ? ([[0, 2], [1, 3]] as const).map(([a, b]) => { const e = (i: number) => mid(found.foot[EDGES[i]![0]]!, found.foot[EDGES[i]![1]]!); return e(a)[1] > e(b)[1] ? a : b }) : []
  const post = found ? found.foot.reduce((m, p, i) => (p[0] > found.foot[m]![0] ? i : m), 0) : 0
  const back = found ? found.foot.reduce((m, p, i) => (p[1] < found.foot[m]![1] ? i : m), 0) : -1
  const ok = +f.l > 0 && +f.w > 0 && +f.h > 0 && (f.kind === 'carton' || +f.g > 0)

  return (
    <dialog ref={box} tabIndex={-1} className="photo" aria-label="Measure from a photo" onClose={close} onClick={(e) => { if (e.target === e.currentTarget) box.current?.close() }}>
      <div className="shot">
        {photo && c && (
          <div ref={pic} className={`pic ${state}`} style={{ aspectRatio: `${c.width} / ${c.height}`, '--ar': c.width / c.height } as React.CSSProperties}>
            <img src={photo.url} alt="Your photo" draggable={false} />
            {found && marks && (
              <>
                <svg viewBox={`0 0 ${c.width} ${c.height}`} aria-hidden="true">
                  <path className="note" d={`${d(...marks.ref)}Z`} />
                  {EDGES.map(([a, b]) => <path key={a} className={a === back || b === back ? 'far' : ''} d={d(found.foot[a]!, found.foot[b]!)} />)}
                  {found.foot.map((p, i) => <path key={i} className={i === back ? 'far' : ''} d={d(p, found.top[i]!)} />)}
                  <path d={`${d(...found.top)}Z`} />
                </svg>
                {low.map((e, i) => <span key={i} className="tag" style={out(mid(found.foot[EDGES[e]![0]]!, found.foot[EDGES[e]![1]]!))}>{cm(i ? found.size.w : found.size.l)} cm</span>)}
                <span className="tag" style={out(mid(found.foot[post]!, found.top[post]!))}>{cm(found.size.h)} cm</span>
                {(['ref', 'top', 'foot'] as const).flatMap((set) => marks[set].map((p, i) => p && <button key={set + i} className={`grab at-${set}`} style={pc(p)} onPointerDown={drag(set, i)} onKeyDown={keys(set, i)} aria-label={`${{ ref: 'Note', top: 'Top', foot: 'Bottom' }[set]} corner ${i + 1}. Arrow keys move it.`} />))}
              </>
            )}
            {loupe && <Loupe url={photo.url} at={px(loupe)} w={c.width} h={c.height} />}
          </div>
        )}
      </div>
      <form className="facts" onSubmit={(e) => { e.preventDefault(); if (!ok) return; if (checking) { setGo({ said: '' }); return } const m = moves(); close(); doMoves(() => apply(m, useTalk.getState().lang)) }}>
        <button type="button" className="icon shut" onClick={() => box.current?.close()} aria-label="Close without adding"><Cross /></button>
        <p className="say" role="status">
          {state === 'reading' ? near ? 'Looking closer' : 'Finding the edges'
            : state === 'broken' ? 'That file isn’t a photo this browser can open.'
            : state === 'failed' ? 'Couldn’t read the photo just now. Try again, or type the size.'
            : state === 'cut' ? 'Part of the note is outside the photo. Take it again with the whole note showing, or type the size.'
            : state === 'noscale' ? 'There’s nothing in the photo to judge the size by. Lay a ₹500 note flat beside it and take it again, or type the size.'
            : checking ? 'Found it. Checking every corner once more.'
            : sure ? 'Check the outline. Drag any corner that’s off.' : 'Not sure about this one. Drag the corners onto the edges.'}
        </p>
        {state !== 'reading' && state !== 'ready' && <Snap kind={asked} className="small again"><Camera />Take another</Snap>}
        <fieldset disabled={state === 'reading'}>
          <div className="mode kinds" role="group" aria-label="What is it">
            <button type="button" aria-pressed={f.kind === 'item'} onClick={() => { hands.current.kind = true; put({ kind: 'item' }) }}>Something to ship</button>
            <button type="button" aria-pressed={f.kind === 'carton'} onClick={() => { hands.current.kind = true; put({ kind: 'carton' }) }}>A box I have</button>
          </div>
          <div className="sizes">
            {f.kind === 'item' && <label className="wide"><span>Name</span><input value={f.name} onChange={(e) => { hands.current.name = true; put({ name: e.target.value }) }} maxLength={32} required autoComplete="off" /></label>}
            {([['l', 'Length cm'], ['w', 'Width cm'], ['h', 'Height cm']] as const).map(([k, label]) => <label key={k}><span>{label}</span><input type="number" inputMode="decimal" step="any" min={0.3} max={120} required value={f[k]} onChange={(e) => { hands.current.size = true; setTouched(true); put({ [k]: e.target.value }) }} /></label>)}
            {f.kind === 'item' && <label className="wide"><span>Weight in grams. A photo can’t tell.</span><input ref={grams} type="number" inputMode="numeric" min={1} max={30000} required value={f.g} onChange={(e) => put({ g: e.target.value })} /></label>}
            {f.kind === 'item' && <label className="wide tick"><input type="checkbox" checked={f.fragile} onChange={(e) => { hands.current.fragile = true; put({ fragile: e.target.checked }) }} /><span>Breakable. Wrap it, and put nothing on top.</span></label>}
          </div>
          <button className="solid" disabled={!ok || !!go}>{go ? 'Checking the corners' : f.kind === 'item' ? 'Add to the order' : 'Add to my boxes'}</button>
          <p className="fine">Photo sizes can be about 1 cm off. Check with a tape before you cut.</p>
        </fieldset>
      </form>
    </dialog>
  )
}

function Loupe({ url, at: [x, y], w, h }: { url: string; at: Pt; w: number; h: number }) {
  const zoom = 2.4, R = 62
  return <i className={`loupe ${x < w / 2 ? 'right' : ''}`} style={{ backgroundImage: `url(${url})`, backgroundSize: `${w * zoom}px ${h * zoom}px`, backgroundPosition: `${R - x * zoom}px ${R - y * zoom}px` }} />
}
