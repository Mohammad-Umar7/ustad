import gsap from 'gsap'
import { create } from 'zustand'
import { cm } from '../engine/analyse'
import type { Bill, Dims, Plan } from '../engine/types'
import type { Lang } from '../shared/wire'
import { flatPose } from '../stage/carton'
import { type Act, direct, HOME, homePts, type Step } from '../stage/director'
import { boxPts, frame } from '../stage/frame'
import { printLabel } from '../stage/label'
import { U } from '../stage/materials'
import { foley, unlockSound } from '../stage/sound'
import { Stage } from '../stage/stage'
import { drop, hush, say, tellTable, useTalk, wire, writeSteps } from '../voice/line'
import { type Outcome, rs, type Show, useShop } from './shop'

/** Plays what the shop decided on the 3D table, and keeps the screen in step with it. */

interface View {
  steps: Step[]; t: number; d: number; at: number; playing: boolean
  guide: { i: number; lines: string[] | null } | null
  compare: boolean; inside: boolean; dragging: boolean
}
export const useView = create<View>(() => ({ steps: [], t: 0, d: 1, at: 0, playing: false, guide: null, compare: false, inside: false, dragging: false }))
export const useLive = create<{ lid: number; outer: Dims | null; bill: Bill | null }>(() => ({ lid: 0, outer: null, bill: null }))
const set = useView.setState, get = useView.getState

let stage: Stage | null = null
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const portrait = () => innerWidth < innerHeight * 0.9 || (innerWidth < 820 && innerHeight > 520)
const cartonOf = (p: Plan) => useShop.getState().cartons.find((c) => c.id === p.cartonId)!

export function mount(canvas: HTMLCanvasElement, overlay: HTMLElement) {
  const s = (stage = new Stage(canvas, overlay))
  s.onTime = (t, d) => { const { steps } = get(); let at = 0; steps.forEach((x, i) => { if (x.at <= t + 0.02) at = i }); set({ t, d, at }) }
  let tier = 0
  s.onLive = (now) => {
    const was = useLive.getState()
    if (!now) { if (was.bill) useLive.setState({ bill: null, outer: null }); tier = 0; return }
    const { lid, outer, bill } = now
    if (Math.abs(was.lid - lid) < 0.05 && was.bill?.cost === bill.cost && was.outer?.l === outer.l && was.bill.actual === bill.actual) return
    if (tier && tier !== bill.cost && s.fx.ruler > 0.9) foley(bill.cost < tier ? 'step' : 'tick')
    tier = bill.cost
    useLive.setState({ lid, outer, bill })
  }
  s.onDrag = (phase) => {
    if (phase === 'start') { unlockSound(); set({ dragging: true }) }
    if (phase !== 'end') return
    set({ dragging: false })
    const p = useShop.getState().sol?.best; if (!p) return
    const home = p.cutTo ?? cartonOf(p).outer.h
    gsap.to(s.fx, { lid: home, duration: 0.9, ease: 'elastic.out(1, 0.55)', onUpdate: () => { const r = s.rig; if (r && r.pose.foldMajor > 0.5) r.pose.h = s.fx.lid; s.touch() } })
  }
  const first = useShop.getState().sol?.best
  if (first) stageAct({ kind: 'act', plan: first })
  return () => { s.dispose(); stage = null }
}
export const resize = (w: number, h: number, insets: { l: number; r: number; t: number; b: number }) => stage?.resize(w, h, insets)
