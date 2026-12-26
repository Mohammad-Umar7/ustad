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
