import { useMemo, useState } from 'react'
import { cm } from '../engine/analyse'
import { ceilingFor } from '../engine/courier'
import type { Courier } from '../engine/types'
import { compare, doMoves, inside, replay, useLive, useView } from '../state/show'
import { amend, kg, rs, useShop, ratesFor } from '../state/shop'
import { bars } from '../stage/label'
import { Again, Beside, Inside } from './icons'

/** Reads like the label on the parcel, but it is live: it follows the lid. */
export function Label() {
  const { sol, courier } = useShop()
  const live = useLive()
  const { dragging, playing } = useView()
  const best = sol?.best
  const lid = best && live.bill && (dragging || playing) ? live : null
  const bill = lid?.bill ?? best?.bill, outer = lid?.outer ?? best?.outer
  const code = useMemo(() => (best ? bars(`${best.outer.l}${best.outer.w}${best.outer.h}${best.bill.cost}`, 58) : []), [best])
  if (!best || !bill || !outer) return null
  const was = sol.before?.bill.cost ?? best.bill.cost, saved = was - best.bill.cost
  const roof = ceilingFor(bill.billed, outer, courier), floor = ceilingFor(bill.billed - courier.slab, outer, courier)
  // While one box is swapped for another, the numbers are still about the old one.
  const same = outer.l === best.outer.l && outer.w === best.outer.w
  const room = Math.max(0, roof - outer.h), bySize = bill.volumetric > bill.billed - courier.slab
  return (
    <section className="label" aria-label="Shipping price">
      <div className="top"><strong>dabba</strong><Mode courier={courier} /></div>
      <dl className="size">
        <div><dt>Length</dt><dd>{cm(outer.l)}</dd></div><div><dt>Width</dt><dd>{cm(outer.w)}</dd></div>
        <div className="hot"><dt>Height</dt><dd>{(outer.h / 10).toFixed(1)}</dd></div><div className="unit">cm</div>
      </dl>
      <dl className="weights">
        <div><dt>On the scale</dt><dd>{Math.round(bill.actual)} g</dd></div>
        <div><dt>By size</dt><dd>{kg(bill.volumetric)}</dd></div>
        <div className="billed"><dt>You’re billed</dt><dd>{bill.billed / 1000} kg</dd></div>
      </dl>
      <div className="cost">
        <output aria-live="polite">{rs(bill.cost)}</output>
        {!same ? <p>for the box<br />on the table</p> : saved <= 0 ? <p>Already the cheapest way.<br />No cutting needed.</p> : bill.cost >= was ? <p>if you ship<br />all that air</p> : <p><s>{rs(was)}</s> without cutting<br /><b>{rs(was - bill.cost)} kept</b></p>}
      </div>
      <div className="room">
        <div className="gauge"><i style={{ width: `${bySize ? Math.min(100, Math.max(3, ((outer.h - floor) / (roof - floor)) * 100)) : 3}%` }} /></div>
        <p>{room < 0.5 ? 'Right at the limit.' : <><b>{room < 10 ? `${Math.floor(room)} mm` : `${cm(Math.floor(room))} cm`}</b> taller and it becomes {rs(bill.cost + courier.nextSlab)}</>}</p>
      </div>
      <svg className="bars" viewBox={`0 0 ${code.reduce((a, b) => a + b, 0)} 20`} preserveAspectRatio="none" aria-hidden="true">
        {code.map((w, i) => (i % 2 ? null : <rect key={i} x={code.slice(0, i).reduce((a, b) => a + b, 0)} width={w} height="20" />))}
      </svg>
    </section>
  )
}

function Mode({ courier }: { courier: Courier }) {
  const pick = (mode: Courier['mode']) => { if (mode !== courier.mode) doMoves(() => amend({ courier: ratesFor(mode) })) }
  return (
    <div className="mode" role="group" aria-label="Sent by">
      <button aria-pressed={courier.mode === 'surface'} onClick={() => pick('surface')}>Surface</button>
      <button aria-pressed={courier.mode === 'air'} onClick={() => pick('air')}>Air</button>
    </div>
  )
}

export function Rates() {
  const { courier } = useShop()
  const [open, setOpen] = useState(false)
  const put = (k: 'firstSlab' | 'nextSlab' | 'divisor', v: string) => { const n = Number(v); if (n > 0 && n !== courier[k]) doMoves(() => amend({ courier: { ...courier, [k]: n } })) }
  return (
    <div className="rates">
      <button className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Done' : 'Example rates. Use your courier’s'}</button>
      {open && (
        <div className="sizes" key={courier.mode}>
          {([['firstSlab', 'First 500 g, ₹'], ['nextSlab', 'Each extra 500 g, ₹'], ['divisor', 'Size divisor']] as const).map(([k, label]) => (
            <label key={k}><span>{label}</span><input type="number" min={1} defaultValue={courier[k]} onBlur={(e) => put(k, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
          ))}
        </div>
      )}
    </div>
  )
}

export function Views() {
  const { compare: twin, inside: open } = useView()
  const sol = useShop((s) => s.sol)
  if (!sol?.best) return null
  return (
    <div className="views">
      <button aria-pressed={open} onClick={() => inside()}><Inside />Look inside</button>
      <button aria-pressed={twin} onClick={() => compare()}><Beside />Compare</button>
      <button onClick={replay}><Again />Replay</button>
    </div>
  )
}
