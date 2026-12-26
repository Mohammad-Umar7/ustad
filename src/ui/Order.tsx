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
