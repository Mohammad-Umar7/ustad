import { useEffect, useRef, useState } from 'react'
import { mount, resize } from '../state/show'
import { rs, useShop } from '../state/shop'
import { setSound } from '../stage/sound'
import { Dock } from './Dock'
import { Sound } from './icons'
import { Label, Rates, Views } from './Label'
import { Order } from './Order'
import { openPhoto, Photo } from './Photo'

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), overlay = useRef<HTMLDivElement>(null)
  const [quiet, setQuiet] = useState(false)
  const [sheet, setSheet] = useState(false)
  const count = useShop((s) => s.order.reduce((n, l) => n + l.qty, 0)), cost = useShop((s) => s.sol?.best?.bill.cost)

  useEffect(() => {
    const stop = mount(canvas.current!, overlay.current!)
    // The camera frames the box in whatever part of the screen the panels leave free.
    const fit = () => {
      const w = innerWidth, h = innerHeight, box = (q: string) => document.querySelector(q)?.getBoundingClientRect()
      const dock = box('.dock'), side = box('.side'), order = box('.order')
      if (h <= 520 && w > h) resize(w, h, { l: (dock?.right ?? w / 2) + 6, r: 10, t: 34, b: 44 })
      else if (w < 820) resize(w, h, { l: 8, r: 8, t: (side?.bottom ?? 90) - 6, b: h - (dock?.top ?? h - 210) - 8 })
      else resize(w, h, { l: (order?.right ?? 300) + 8, r: w - (side?.left ?? w - 320) + 8, t: 16, b: Math.max(120, h - (dock?.top ?? h - 200) - 24) })
    }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(document.body); for (const q of ['.dock', '.side']) { const el = document.querySelector(q); if (el) ro.observe(el) }
    return () => { ro.disconnect(); stop() }
  }, [])

  // Drop a photo anywhere, or paste one.
  useEffect(() => {
    const pick = (l?: FileList | null) => [...(l ?? [])].find((f) => f.type.startsWith('image/'))
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }
    const drop = (e: DragEvent) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); const f = pick(e.dataTransfer.files); if (f) openPhoto(f) }
    const paste = (e: ClipboardEvent) => { const f = pick(e.clipboardData?.files); if (f) openPhoto(f) }
    addEventListener('dragover', over); addEventListener('drop', drop); addEventListener('paste', paste)
    return () => { removeEventListener('dragover', over); removeEventListener('drop', drop); removeEventListener('paste', paste) }
  }, [])

  return (
    <main className={sheet ? 'sheet' : ''}>
      <canvas ref={canvas} className="stage" aria-label="Your parcel in 3D. Drag to turn it, drag the orange handle to change the height." />
      <div ref={overlay} className="overlay" aria-hidden="true" />
      <h1>dabba</h1>
      <div className="left"><Order /></div>
      <div className="side"><Label /><Rates /><Views /></div>
      <Dock />
      <button className="icon sound" onClick={() => { setSound(quiet); setQuiet(!quiet) }} aria-pressed={quiet} aria-label={quiet ? 'Turn table sounds on' : 'Turn table sounds off'}><Sound off={quiet} /></button>
      <button className="handle" onClick={() => setSheet(!sheet)} aria-expanded={sheet}>{sheet ? 'Back to the box' : `Order, ${count} ${count === 1 ? 'item' : 'items'}`}{cost && !sheet ? <b>{rs(cost)}</b> : null}</button>
      <Photo />
    </main>
  )
}
