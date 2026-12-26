import { type FormEvent, useState } from 'react'
import { cm, dimsCm } from '../engine/analyse'
import type { Verdict } from '../engine/types'
import type { Move } from '../shared/moves'
import { doMoves } from '../state/show'
import { apply, rs, useShop } from '../state/shop'
import { useTalk } from '../voice/line'
import { Camera, Cross, NoStack, ThisWayUp, Undo } from './icons'
import { Snap } from './Photo'

const go = (...m: Move[]) => doMoves(() => apply(m, useTalk.getState().lang))

const why = (v: Verdict) => {
  const w = v.why
  if (!w || w.kind === 'volume') return 'too small'
  if (w.kind === 'too-big') return `${cm(w.short)} cm too short`
  return w.short ? `${cm(w.short)} cm short of room` : 'can’t hold it all'
}

function Sizes({ cta, fields, onDone }: { cta: string; fields: [name: string, label: string, max: number][]; onDone: (v: Record<string, string>) => void }) {
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); onDone(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>) }
  return (
    <form className="sizes" onSubmit={submit}>
      {fields.map(([name, label, max]) => (
        <label key={name} className={max ? '' : 'wide'}>
          <span>{label}</span>
          {max ? <input name={name} type="number" inputMode="decimal" required min={name === 'g' ? 1 : 0.3} max={max} step="any" /> : <input name={name} required maxLength={32} autoComplete="off" />}
        </label>
      ))}
      <button className="small">{cta}</button>
    </form>
  )
}

export function Order() {
  const { order, products, cartons, sol, past, trouble } = useShop()
  const [open, setOpen] = useState<'' | 'item' | 'box'>('')
  const spare = products.filter((p) => !order.some((l) => l.productId === p.id))
  return (
    <section className="order" aria-label="Order and boxes">
      <header><h2>Order</h2><button className="icon" onClick={() => go({ op: 'undo' })} disabled={!past.length} aria-label="Undo the last change" title="Undo"><Undo /></button></header>
      <ul>
        {order.map((l) => {
          const p = products.find((x) => x.id === l.productId)!
          return (
            <li key={p.id} className="item">
              <div className="what"><b>{p.name}</b><span>{dimsCm(p.size)} cm, {p.weight} g</span></div>
              <div className="count" role="group" aria-label={`How many: ${p.name}`}>
                <button onClick={() => go({ op: 'add', item: p.id, qty: -1 })} aria-label={`One less ${p.name}`}>−</button>
                <output>{l.qty}</output>
                <button onClick={() => go({ op: 'add', item: p.id, qty: 1 })} aria-label={`One more ${p.name}`}>+</button>
              </div>
              <div className="marks">
                <button aria-pressed={p.upright} onClick={() => go({ op: 'rule', item: p.id, rule: p.upright ? 'anyway' : 'upright' })}><ThisWayUp />This way up</button>
                <button aria-pressed={p.noStack} onClick={() => go({ op: 'rule', item: p.id, rule: p.noStack ? 'stack' : 'nostack' })}><NoStack />Nothing on top</button>
              </div>
            </li>
          )
        })}
        {!order.length && <li className="none">Nothing yet. Say what you’re shipping, or add it here.</li>}
      </ul>
      {trouble && <p className="trouble" role="status">{trouble[0]!.toUpperCase() + trouble.slice(1)}.</p>}
      <button className="more" aria-expanded={open === 'item'} onClick={() => setOpen(open === 'item' ? '' : 'item')}>Add an item</button>
      {open === 'item' && (
        <div className="drawer">
          <Snap kind="item" className="pick snap"><Camera /><b>Measure it from a photo</b></Snap>
          {spare.map((p) => <button key={p.id} className="pick" onClick={() => { go({ op: 'add', item: p.id, qty: 1 }); setOpen('') }}><b>{p.name}</b><span>{dimsCm(p.size)}</span></button>)}
          <Sizes cta="Add it" fields={[['name', 'Something else', 0], ['l', 'Length cm', 120], ['w', 'Width cm', 120], ['h', 'Height cm', 120], ['g', 'Grams', 30000]]}
            onDone={(v) => { go({ op: 'new', name: v.name!.trim(), l: +v.l!, w: +v.w!, h: +v.h!, grams: +v.g!, qty: 1 }); setOpen('') }} />
        </div>
      )}
      <header><h2>Boxes you have</h2></header>
      <ul className="boxes">
        {cartons.map((c) => {
          const v = sol?.verdicts.find((x) => x.cartonId === c.id), using = sol?.best?.cartonId === c.id
          return (
            <li key={c.id} className={using ? 'using' : ''}>
              <b>{c.name}</b><span>{dimsCm(c.outer)}</span>
              <em>{!v ? '' : using ? (sol!.best!.cutTo !== null ? `cut to ${cm(sol!.best!.cutTo)} cm` : 'as it is') : v.plan ? rs(v.plan.bill.cost) : why(v)}</em>
              {cartons.length > 1 && <button className="icon gone" onClick={() => go({ op: 'out', box: c.id })} aria-label={`I don’t have the ${c.name} box`} title="I don’t have this one"><Cross /></button>}
            </li>
          )
        })}
      </ul>
      <button className="more" aria-expanded={open === 'box'} onClick={() => setOpen(open === 'box' ? '' : 'box')}>Add a box</button>
      {open === 'box' && <div className="drawer"><Snap kind="carton" className="pick snap"><Camera /><b>Measure it from a photo</b></Snap><Sizes cta="Add it" fields={[['l', 'Length cm', 120], ['w', 'Width cm', 120], ['h', 'Height cm', 120]]} onDone={(v) => { go({ op: 'carton', l: +v.l!, w: +v.w!, h: +v.h! }); setOpen('') }} /></div>}
    </section>
  )
}
