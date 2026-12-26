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
