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

function stageAct(o: Extract<Show, { kind: 'act' }>, fresh = false) {
  const s = stage; if (!s) return
  const shop = useShop.getState(), carton = cartonOf(o.plan)
  endCompare(); if (fresh) s.clear()
  const act: Act = { plan: o.plan, carton, products: shop.products, courier: shop.courier, clash: o.clash, refuse: o.refuse, free: o.free, fresh: o.fresh }
  s.canDrag = false; stopStep()
  const cue = direct(s, act, { portrait: portrait() })
  const print = () => {
    const m = s.rig!.labelMat; m.map?.dispose()
    m.map = printLabel({ size: `${cm(o.plan.outer.l)}×${cm(o.plan.outer.w)}×${cm(o.plan.outer.h)}`, billed: `${o.plan.bill.billed / 1000} kg`, mode: shop.courier.mode === 'air' ? 'Air' : 'Surface' }); m.needsUpdate = true
  }
  print()
  s.tl = cue.tl
  set({ steps: cue.steps, t: 0, d: cue.tl.duration(), at: 0, playing: true, inside: false })
  cue.tl.eventCallback('onComplete', () => { s.canDrag = true; s.touch(30); s.onTime(cue.tl.duration(), cue.tl.duration()); set({ playing: false }) })
  if (calm() && !fresh) { cue.tl.progress(1); s.touch(30) } else cue.tl.play(0)
  return cue
}

/** Jump anywhere in the film. */
export function seek(t: number) {
  const s = stage; if (!s?.tl) return
  stopStep()
  hushGuide(); endCompare(); s.tl.pause(); s.tl.time(t); s.canDrag = t >= s.tl.duration() - 0.01; s.onTime(t, s.tl.duration()); s.touch(30); set({ playing: false })
}
export function toggle() {
  const s = stage; if (!s?.tl) return
  unlockSound()
  if (get().playing) { s.tl.pause(); set({ playing: false }) } else if (s.tl.progress() >= 0.999) replay()
  else { s.tl.play(); set({ playing: true }) }
}
export function replay() { const p = useShop.getState().sol?.best; if (p) { endGuide(); stageAct({ kind: 'act', plan: p }, true) } }

// ── comparing with the ordinary way ─────────────────────────────────────────

let sliding: gsap.core.Tween[] = []
export function compare(on = !get().compare) {
  const s = stage, sol = useShop.getState().sol
  if (!s || !sol?.best || !sol.before) return
  if (!on) { endCompare(true); return }
  finishFilm()
  const c = useShop.getState().cartons.find((x) => x.id === sol.before!.cartonId)!, ours = cartonOf(sol.best)
  const rig = s.setTwin(c, rs(sol.before.bill.cost), rs(sol.best.bill.cost))!
  const beside = -((ours.outer.l + c.outer.l) / 2) * U - 0.75, up = portrait()
  Object.assign(rig.pose, flatPose(c), { open: 1, botMinor: 1, botMajor: 1, flapMinor: 1, flapMajor: 1, tape: 1, label: 0, x: up ? 0 : beside - 2.5, y: 0, z: up ? -((ours.outer.w + c.outer.w) / 2) * U - 3 : -1.5 })
  for (const t of sliding) t.kill()
  sliding = [gsap.to(rig.pose, { x: up ? 0 : beside, z: up ? -((ours.outer.w + c.outer.w) / 2) * U - 0.7 : 0, duration: 0.8, ease: 'power3.out', onUpdate: () => s.touch() }), gsap.to(s.fx, { twin: 1, ruler: 0, dims: 0, duration: 0.5, delay: 0.35, onUpdate: () => s.touch() })]
  const tx = up ? 0 : beside, tz = up ? -((ours.outer.w + c.outer.w) / 2) * U - 0.7 : 0
  const both = [...boxPts(ours.outer, (sol.best.cutTo ?? ours.outer.h) * U + 0.75), ...boxPts(c.outer, c.outer.h * U + 0.75, tx, tz)]
  gsap.to(s.shot, { ...frame(0.34, 0.36, both), duration: 1, ease: 'power3.inOut', onUpdate: () => s.touch() })
  s.recentre(); foley('slide'); s.canDrag = false; set({ compare: true })
}
function endCompare(back = false) {
  const s = stage; if (!s || !get().compare) return
  for (const t of sliding) t.kill()
  sliding = []
  set({ compare: false }); s.setTwin(null); s.fx.twin = 0
  if (back) { home(); sliding = [gsap.to(s.fx, { ruler: 1, dims: 1, duration: 0.4, onUpdate: () => s.touch() })]; s.canDrag = true }
}
function home() {
  const s = stage, p = useShop.getState().sol?.best; if (!s || !p) return
  gsap.to(s.shot, { ...frame(HOME.az, HOME.el, homePts(p, cartonOf(p))), duration: 0.9, ease: 'power3.inOut', onUpdate: () => s.touch() })
}
function finishFilm() { const s = stage; stopStep(); if (s?.tl && s.tl.progress() < 1) { s.tl.pause(); s.tl.progress(1); s.canDrag = true; s.onTime(s.tl.duration(), s.tl.duration()) } s?.tl?.pause(); set({ playing: false }) }

export function inside(on = !get().inside) {
  const s = stage, r = s?.rig; if (!s || !r) return
  endCompare(true); finishFilm()
  gsap.to(r.pose, { xray: on ? 1 : 0, label: on ? 0 : 1, tape: on ? 0 : 1, duration: 0.5, ease: 'power2.inOut', onUpdate: () => s.touch() })
  set({ inside: on })
}
function turnBox() {
  const s = stage; if (!s) return
  const from = s.shot.az
  gsap.to(s.shot, { az: from + Math.PI * 2, duration: 3.2, ease: 'power1.inOut', onUpdate: () => s.touch(), onComplete: () => { s.shot.az = from; s.settle(); s.touch() } })
}

// ── packing together, hands full ────────────────────────────────────────────

const place = (p: Plan, uid: string) => {
  const it = p.placements.find((x) => x.uid === uid)!, cx = (it.x + it.dx / 2) / p.inner.l, cy = (it.y + it.dy / 2) / p.inner.w
  const side = it.dx > p.inner.l * 0.66 ? '' : cx < 0.42 ? 'left' : cx > 0.58 ? 'right' : 'middle', deep = it.dy > p.inner.w * 0.66 ? '' : cy < 0.42 ? 'back' : cy > 0.58 ? 'front' : 'middle'
  return { side, deep, up: it.z > 1 }
}
function script(plan: Plan, steps: Step[]): Record<string, unknown>[] {
  const shop = useShop.getState(), c = cartonOf(plan)
  const hi: Record<string, string> = { left: 'बाईं तरफ', right: 'दाईं तरफ', middle: 'बीच में', back: 'पीछे', front: 'आगे' }
  const pick = (h: string, e: string) => (useTalk.getState().lang === 'hi' ? h : e)
  return steps.map((s) => {
    switch (s.id) {
      case 'carton': return { do: 'take this box, open it up, fold the bottom flaps and tape the bottom', box: `${c.name}, ${cm(c.outer.l)} x ${cm(c.outer.w)} x ${cm(c.outer.h)} cm`, plain: pick(`${cm(c.outer.l)} बाय ${cm(c.outer.w)} वाला बॉक्स लो और नीचे से टेप करो।`, `Take the ${c.name.toLowerCase()} box and tape the bottom.`) }
      case 'item': {
        const p = shop.products.find((x) => x.id === s.productId)!, w = place(plan, s.uid!)
        const flat = Math.abs(p.size.l - p.size.w) < 8
        return {
          do: `${p.pad >= 4 ? 'bubble-wrap it, then ' : ''}put it in${s.way === 'edge' ? ', standing on its edge' : s.way === 'across' && !flat ? ', with its long side going front to back' : ''}`, item: p.name, where: [w.up ? 'on top of the others' : '', w.deep, w.side].filter(Boolean).join(' ') || 'flat on the bottom',
          plain: pick(`${p.name} को ${[w.side, w.deep].filter(Boolean).map((x) => hi[x]).join(', ') || 'नीचे'} रखो।`, `Put the ${p.name.toLowerCase()} in${w.side || w.deep ? `, ${[w.deep, w.side].filter(Boolean).join(' ')}` : ''}.`),
        }
      }
      case 'look': return { do: 'look how much empty space is left on top; if they ship it like this they pay for that air', plain: pick('देखो, ऊपर इतनी जगह खाली है।', 'See the empty space on top.') }
      case 'cut': return { do: 'cut straight down all four corners of the box to this height, then fold the sides there', cut_down_to: `${cm(plan.cutTo!)} cm above the table`, plain: pick(`चारों कोने ऊपर से ${cm(plan.cutTo!)} cm तक काटो।`, `Cut all four corners down to ${cm(plan.cutTo!)} cm.`) }
      case 'close': return { do: 'fold the short sides in, then the long sides over them', plain: pick('पहले छोटी साइड मोड़ो, फिर बड़ी साइड।', 'Fold the short sides in, then the long ones.') }
      case 'label': return { do: 'tape it shut and stick the label on; it is done', courier_price: rs(plan.bill.cost), plain: pick(`टेप लगाओ, लेबल चिपकाओ। खर्च ${rs(plan.bill.cost)}।`, `Tape it, stick the label on. It ships for ${rs(plan.bill.cost)}.`) }
      default: return { do: 'watch', plain: '' }
    }
  })
}

export async function startGuide() {
  const plan = useShop.getState().sol?.best, s = stage; if (!plan || !s) return
  unlockSound(); drop()
  const lang = useTalk.getState().lang
  const cue = stageAct({ kind: 'act', plan }, true); if (!cue) return
  cue.tl.pause(0); set({ playing: false, guide: { i: 0, lines: null } })
  useTalk.setState({ phase: 'thinking', dabba: '' })
  const mine = cue.tl
  void play(0, null)
  const lines = await writeSteps(script(plan, cue.steps), lang)
  if (s.tl !== mine || !get().guide) return
  set((v) => ({ guide: v.guide && { ...v.guide, lines } })); tellTable()
  void say(lines[get().guide?.i ?? 0]!, lang)
}
/** One step of packing together is its own little tween on the film; it has to be stopped with it. */
let stepping: gsap.core.Tween | null = null
function stopStep() { stepping?.kill(); stepping = null }
function play(i: number, line: string | null) {
  const s = stage, v = get(), step = v.steps[i]; if (!s?.tl || !step) return
  const next = v.steps[i + 1]
  set({ guide: v.guide && { ...v.guide, i } }); s.tl.pause()
  if (Math.abs(s.tl.time() - step.at) > 0.6) s.tl.time(step.at)
  s.touch(20)
  const end = next ? next.at : s.tl.duration()
  stopStep()
  stepping = s.tl.tweenTo(end, { duration: Math.max(0.6, end - s.tl.time()), ease: 'none', onUpdate: () => { s.touch(10); s.onTime(s.tl!.time(), s.tl!.duration()) }, onComplete: () => { if (!next) s.canDrag = true } })
  if (line) void say(line, useTalk.getState().lang)
  tellTable()
}
export function step(by: number) {
  const g = get().guide; if (!g) { if (by > 0) void startGuide(); return }
  const i = g.i + by
  if (i >= get().steps.length) { hush(); endGuide(); foley('slap'); return }
  play(Math.max(0, i), g.lines?.[Math.max(0, i)] ?? null)
}
export function endGuide() { stopStep(); if (get().guide) { set({ guide: null }); tellTable() } }
function hushGuide() { if (get().guide) { hush(); endGuide() } }

/** Returns true when the show does its own talking. */
function present(o: Outcome): boolean {
  const { show } = o
  if (!useShop.getState().order.length) { endGuide(); endCompare(); stage?.clear() }
  switch (show.kind) {
    case 'act': endGuide(); stageAct(show); return false
    case 'guide': void startGuide(); return true
    case 'next': step(1); return true
    case 'back': step(-1); return true
    case 'repeat': { const g = get().guide; if (g) step(0); else replay(); return true }
    case 'stop': hush(); if (get().playing) toggle(); return true
    case 'compare': compare(true); return false
    case 'inside': inside(true); return true
    case 'close': inside(false); endCompare(true); return true
    case 'turn': turnBox(); return true
    default: return false
  }
}
wire({ note: () => { const g = get().guide; return g ? `step ${g.i + 1} of ${get().steps.length}` : '' }, show: (o, _l: Lang) => present(o) })

/** For taps and forms: same path as the voice, without the talking. */
export function doMoves(run: () => Outcome) { unlockSound(); drop(); useTalk.setState({ you: '', dabba: '', note: '' }); present(run()); tellTable() }
