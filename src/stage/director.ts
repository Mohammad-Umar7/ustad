import gsap from 'gsap'
import type { Collision } from '../engine/analyse'
import { slabUp, volumetric, price } from '../engine/courier'
import type { Carton, Courier, Dims, Placement, Plan, Product } from '../engine/types'
import type { CartonRig } from './carton'
import * as THREE from 'three'
import { boxPts, frame, rulerPts } from './frame'
import { Good } from './goods'
import { U } from './materials'
import { foley } from './sound'
import { turnNo } from './turn'
import type { Stage } from './stage'
import type { Band } from './table'

export type StepId = 'carton' | 'item' | 'clash' | 'look' | 'cut' | 'close' | 'label'
export interface Step { id: StepId; at: number; end: number; uid?: string; productId?: string; /** Tipped off its base, or just turned round on it. */ way?: 'edge' | 'across' }
export interface Act {
  plan: Plan
  carton: Carton
  products: Product[]
  courier: Courier
  /** The extra item that did not fit the parcel already on the table. */
  clash?: { product: Product; hit: Collision; text: string } | undefined
  /** The extra item is turned away and the parcel stays as it was. */
  refuse?: boolean | undefined
  /** A whole new order: clear the table and start with a flat carton. */
  fresh?: boolean | undefined
  /** Item to show going into the free gap. */
  free?: string | undefined
}
export interface Cue { tl: gsap.core.Timeline; steps: Step[] }

/** Where the camera settles once the parcel is closed. */
export const HOME = { az: 0.62, el: 0.42 }
export const homePts = (plan: Plan, c: Carton) => [...boxPts(c.outer, (plan.cutTo ?? c.outer.h) * U, 0, 0, 0.3), ...rulerPts(c.outer, Math.max(plan.cutTo ?? 0, c.outer.h * 0.8) * U, HOME.az)]

/** Every price between the table and the top of the uncut carton. */
export function bandsFor(o: Dims, actual: number, c: Courier, topMm: number): Band[] {
  const bands: Band[] = []
  const per = (c.slab * c.divisor) / (o.l * o.w)
  const least = slabUp(actual, c)
  let from = 0
  for (let billed = least; from < topMm && bands.length < 40; billed += c.slab) {
    const to = Math.min(topMm, (billed / c.slab) * per)
    if (to > from) bands.push({ from, to, cost: price(billed, c), billed })
    from = to
  }
  void volumetric
  return bands
}

export function direct(stage: Stage, act: Act, opts: { portrait: boolean }): Cue {
  const { plan, carton, products } = act
  const byId = new Map(products.map((p) => [p.id, p]))
  const fx = stage.fx, shot = stage.shot
  const steps: Step[] = []
  stage.tl?.kill()
  for (const uid of stage.leaving) stage.dropGood(uid)
  stage.leaving = []
  const were = new Set(stage.goods.values())
  stage.recentre(0.8)

  // Only the newest carton matters; anything older than the one leaving is already off the table.
  while (stage.rigs.length > 1) stage.dropRig(stage.rigs[0]!)
  const old = stage.rig
  const cutBelow = old && old.pose.trim > 0.01 && old.pose.h < (plan.cutTo ?? carton.outer.h) - 0.5
  const same = !!old && old.spec.id === carton.id && old.spec.outer.h === carton.outer.h && !cutBelow && old.pose.open > 0.98 && old.pose.x === 0
  const canStay = same && !act.fresh && (!act.clash || !!act.refuse)

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.inOut' }, onUpdate: () => stage.touch(4) })
  const at = () => tl.duration()
  const say = (n: Parameters<typeof foley>[0], t: number) => tl.call(() => { if (!stage.tl?.paused()) foley(n) }, undefined, t)
  const L = carton.outer.l * U, W = carton.outer.w * U, H = carton.outer.h * U
  const cam = (t: number, d: number, az: number, el: number, pts: THREE.Vector3[], pad?: number) => tl.to(shot, { ...frame(az, el, pts, pad), duration: d, ease: 'power2.inOut' }, t)

  // ── where things wait on the table ────────────────────────────────────────
  const waiting = new Map<string, { x: number; y: number; z: number }>()
  {
    const list = [...plan.placements]
    if (opts.portrait) {
      let x = 0, z = W / 2 + 0.75, row: { uid: string; w: number }[] = [], deep = 0
      const flush = () => { let c = -(x - 0.25) / 2; for (const r of row) { const w = waiting.get(r.uid)!; w.x = c + r.w / 2; w.z = z + deep / 2; c += r.w + 0.25 } z += deep + 0.25; x = 0; deep = 0; row = [] }
      for (const p of list) {
        const s = byId.get(p.productId)!.size
        if (x + s.l * U > 4.4 && row.length) flush()
        waiting.set(p.uid, { x: 0, y: (s.h / 2) * U, z: 0 }); row.push({ uid: p.uid, w: s.l * U }); x += s.l * U + 0.25; deep = Math.max(deep, s.w * U)
      }
      if (row.length) flush()
    } else {
      let x = -L / 2 - 0.75, z = W / 2 + 0.35, col = 0
      for (const p of list) {
        const s = byId.get(p.productId)!.size
        if (z - s.w * U < -2.3) { x -= col + 0.3; z = W / 2 + 0.35; col = 0 }
        waiting.set(p.uid, { x: x - (s.l / 2) * U, y: (s.h / 2) * U, z: z - (s.w / 2) * U })
        z -= s.w * U + 0.3; col = Math.max(col, s.l * U)
      }
    }
  }
  const goodsPts = plan.placements.flatMap((p) => { const w = waiting.get(p.uid)!, z = byId.get(p.productId)!.size; return boxPts({ l: z.l, w: z.w, h: 0 }, z.h * U, w.x, w.z) })
  const spot = (p: Placement, rig: CartonRig | { spec: Carton }) => {
    const o = rig.spec.outer, t = rig.spec.wall
    return { x: (-o.l / 2 + t + p.x + p.dx / 2) * U, y: (2 * t + p.z + p.dz / 2) * U, z: (-o.w / 2 + t + p.y + p.dy / 2) * U }
  }

  // ── reopen whatever is on the table ───────────────────────────────────────
  const shut = old && (old.pose.foldMajor > 0.02 || old.pose.flapMajor > 0.02 || old.pose.label > 0.02 || old.pose.tape > 0.02)
  if (old && (canStay || act.clash)) {
    const p = old.pose
    tl.to(fx, { ruler: 0, dims: 0, air: 0, gap: 0, clash: 0, duration: 0.3 }, 0)
    if (shut) {
      say('tape', 0.02)
      tl.to(p, { label: 0, duration: 0.3, ease: 'power2.in' }, 0).to(p, { tape: 0, duration: 0.32, ease: 'power2.in' }, 0.08)
      say('fold', 0.34)
      if (p.trim > 0.5) { tl.to(p, { foldMajor: -0.5, duration: 0.5 }, 0.34).to(p, { foldMinor: -0.5, duration: 0.5 }, 0.46) }
      else { tl.to(p, { flapMajor: -0.72, duration: 0.5 }, 0.34).to(p, { flapMinor: -0.72, duration: 0.5 }, 0.46) }
    }
    tl.to(p, { xray: 1, duration: 0.5 }, shut ? 0.5 : 0)
  }

  // ── the one that does not fit ─────────────────────────────────────────────
  if (act.clash && old) {
    const { product, hit } = act.clash
    const uid = hit.at.uid
    stage.dropGood(uid)
    const g = new Good(uid, product); g.pose.turn = turnNo(hit.at.turn); stage.addGood(g)
    stage.hitBlocks = hit.hits; stage.clashText = act.clash.text
    const oL = old.spec.outer.l * U, oW = old.spec.outer.w * U, oH = old.spec.outer.h * U
    const home = opts.portrait ? { x: 0, z: oW / 2 + 1.4 } : { x: -oL / 2 - 1.4, z: 0.4 }
    Object.assign(g.pose, { ...home, y: (product.size.h / 2) * U, scale: 0 })
    const to = spot(hit.at, old)
    const topOf = Math.max(...hit.hits.map((h) => h.z + h.dz)) * U + 2 * old.spec.wall * U
    const rest = topOf + (hit.at.dz / 2) * U
    let t = Math.max(at(), 0.5)
    const from = t
    cam(0, 1, 0.5, 0.55, [...boxPts(old.spec.outer, oH * 0.6 + 1.6, 0, 0, 0.25), ...boxPts({ l: product.size.l, w: product.size.w, h: 0 }, 0.6, home.x, home.z)])
    tl.to(g.pose, { scale: 1, duration: 0.35, ease: 'back.out(1.5)' }, t); say('pop', t)
    tl.to(g.pose, { wrap: 1, duration: 0.3 }, t + 0.25)
    t += 0.4
    tl.to(g.pose, { x: to.x, z: to.z, r: 1, duration: 0.75, ease: 'power2.inOut' }, t)
    tl.to(g.pose, { y: Math.max(rest, oH * 0.6) + 0.8, duration: 0.55, ease: 'power2.out' }, t)
    tl.to(g.pose, { y: rest, duration: 0.42, ease: 'power2.in' }, t + 0.72)
    t += 1.14; say('clash', t)
    tl.to(g.pose, { y: rest + 0.09, duration: 0.09, ease: 'power2.out' }, t).to(g.pose, { y: rest + 0.01, duration: 0.12, ease: 'power2.in' }, t + 0.09)
    tl.to(g.pose, { hot: 1, ghost: 1, duration: 0.18 }, t).to(fx, { clash: 1, duration: 0.25 }, t + 0.05)
    // Show where it would have to be, passing straight through its neighbour.
    tl.to(g.pose, { y: to.y, duration: 0.5, ease: 'power2.inOut' }, t + 0.4)
    steps.push({ id: 'clash', at: from, end: t + 1.7, productId: product.id })
    t += 1.9
    tl.to(fx, { clash: 0, duration: 0.25 }, t).to(g.pose, { hot: 0, ghost: 0, y: oH + 0.8, duration: 0.45, ease: 'power2.in' }, t)
    tl.to(g.pose, { ...home, duration: 0.6, ease: 'power2.inOut' }, t + 0.25).to(g.pose, { r: 0, wrap: 0, y: (product.size.h / 2) * U, duration: 0.5, ease: 'power2.inOut' }, t + 0.45)
    // It joins the order under its real name.
    const real = act.refuse ? undefined : plan.placements.find((p) => p.productId === product.id && !stage.goods.has(p.uid))
    if (real) { stage.goods.delete(uid); const h = g as { uid: string }; h.uid = real.uid; stage.goods.set(real.uid, g) }
  }

  // ── swap cartons ──────────────────────────────────────────────────────────
  let rig: CartonRig
  const stays = new Set<string>()
  if (canStay && old) {
    rig = old
    for (const p of plan.placements) {
      const g = stage.goods.get(p.uid); if (!g || g.pose.r < 0.99) continue
      const s = spot(p, old)
      if (Math.hypot(g.pose.x - s.x, g.pose.y - s.y, g.pose.z - s.z) < 0.004) stays.add(p.uid)
    }
    // Something new has to go underneath? Then everything comes out first.
    const blocked = plan.placements.some((n) => !stays.has(n.uid) && plan.placements.some((k) => stays.has(k.uid) && k.z + k.dz > n.z + 0.1 && k.x < n.x + n.dx - 0.1 && n.x < k.x + k.dx - 0.1 && k.y < n.y + n.dy - 0.1 && n.y < k.y + k.dy - 0.1))
    if (blocked) stays.clear()
  } else {
    let t = act.clash ? Math.max(0, at() - 0.75) : 0
    for (const [uid, g] of stage.goods) {
      const home = waiting.get(uid); if (!home) continue
      const inBox = g.pose.r > 0.5
      const d = inBox ? 0.55 : 0.4
      if (inBox) { tl.to(g.pose, { y: H + 0.9, duration: d * 0.7, ease: 'power2.out' }, t); say('wrap', t) }
      tl.to(g.pose, { x: home.x, z: home.z, duration: d, ease: 'power2.inOut' }, t + (inBox ? 0.25 : 0))
      tl.to(g.pose, { y: home.y, r: 0, wrap: 0, duration: 0.42, ease: 'power2.inOut' }, t + (inBox ? 0.4 : 0))
      t += 0.1
    }
    if (old) {
      const t0 = Math.max(at() - 0.35, 0)
      if (!act.clash) tl.to(fx, { ruler: 0, dims: 0, air: 0, gap: 0, clash: 0, duration: 0.25 }, 0)
      if (!act.clash) tl.to(old.pose, { label: 0, tape: 0, duration: 0.2 }, 0)
      say('slide', t0)
      tl.to(old.pose, { x: 2.5, z: -11, duration: 0.7, ease: 'power2.in' }, t0)
      tl.set(old.pose, { show: 0 }, t0 + 0.7)
    }
    rig = stage.addRig(carton)
    const p = rig.pose, F = W / 2
    const t1 = old ? Math.max(0, at() - 0.35) : 0
    fx.swap = old ? 0 : 1
    p.show = 0
    tl.set(p, { show: 1 }, t1).set(fx, { swap: 1 }, t1)
    Object.assign(p, { x: 5.5, z: -7.5, y: F + 0.35, open: 0.0, yaw: -0.9, flapMinor: 0, flapMajor: 0 })
    say('slide', t1 + 0.1)
    tl.to(p, { x: 0, z: 0, yaw: 0, duration: 0.85, ease: 'power3.out' }, t1)
    say('pop', t1 + 0.72)
    tl.to(p, { open: 1, duration: 0.6, ease: 'back.out(1.25)' }, t1 + 0.58)
    tl.to(p, { botMinor: 1, duration: 0.3, ease: 'power2.inOut' }, t1 + 1.08).to(p, { botMajor: 1, duration: 0.32, ease: 'power2.inOut' }, t1 + 1.24); say('fold', t1 + 1.3)
    tl.to(p, { y: 0, duration: 0.34, ease: 'power2.in' }, t1 + 1.42); say('land', t1 + 1.76)
    tl.to(p, { flapMinor: -0.72, duration: 0.4, ease: 'power2.out' }, t1 + 1.5).to(p, { flapMajor: -0.72, duration: 0.4, ease: 'power2.out' }, t1 + 1.6)
    tl.set(fx, { lid: carton.outer.h }, t1)
    cam(t1, 1.5, 0.56, 0.5, [...boxPts(carton.outer, H + 0.2, 0, 0, W * 0.3), ...goodsPts])
    steps.push({ id: 'carton', at: t1, end: t1 + 1.8 })
  }

  // ── goods leaving the order ───────────────────────────────────────────────
  const wanted = new Set(plan.placements.map((p) => p.uid))
  const gone: string[] = []
  for (const [uid, g] of stage.goods) if (!wanted.has(uid)) {
    const t = same ? Math.max(0.4, at() - 0.1) : 0
    if (g.pose.r > 0.5) tl.to(g.pose, { y: H + 1, duration: 0.35, ease: 'power2.in' }, t)
    tl.to(g.pose, { scale: 0, duration: 0.3, ease: 'power2.in' }, t + (g.pose.r > 0.5 ? 0.25 : 0)); say('wrap', t)
    gone.push(uid)
  }
  // Clean up only when the act has really finished, so scrubbing backwards still works.
  stage.leaving = gone

  // ── new goods arrive ──────────────────────────────────────────────────────
  let ta = canStay ? Math.max(at() - 0.2, 0) : Math.max(0, at() - 1.2)
  for (const p of plan.placements) {
    const here = stage.goods.get(p.uid)
    if (here) {
      // It may have been caught halfway through the last act: still growing, or still red from not fitting.
      if (were.has(here)) tl.to(here.pose, { scale: 1, hot: 0, ghost: 0, duration: 0.2 }, 0)
      continue
    }
    const g = new Good(p.uid, byId.get(p.productId)!)
    const home = waiting.get(p.uid)!
    Object.assign(g.pose, { ...home, y: home.y + 0.55, scale: 0, r: 0 })
    stage.addGood(g)
    tl.to(g.pose, { scale: 1, duration: 0.3, ease: 'power2.out' }, ta).to(g.pose, { y: home.y, duration: 0.34, ease: 'bounce.out' }, ta + 0.1); say('drop', ta + 0.22)
    ta += Math.max(0.07, 0.2 - plan.placements.length * 0.012)
  }

  // ── pack ──────────────────────────────────────────────────────────────────
  const todo = plan.placements.filter((p) => !stays.has(p.uid))
  const pace = todo.length > 5 ? 0.62 : todo.length > 3 ? 0.8 : 1
  let t = at() + 0.05
  const rim = (old === rig && rig.pose.trim > 0.5 ? rig.pose.h * U : H)
  if (todo.length) cam(t - 0.1, 1.2, 0.44, 0.62, [...boxPts(carton.outer, rim + 0.75, 0, 0, W * 0.25), ...goodsPts])
  for (const p of todo) {
    const g = stage.goods.get(p.uid)!
    const s = spot(p, { spec: carton }), start = t
    tl.set(g.pose, { turn: turnNo(p.turn) }, t)
    if (act.free === p.uid) {
      stage.gapBlock = { x: p.x, y: p.y, z: p.z, dx: p.dx, dy: p.dy, dz: p.dz }
      tl.to(fx, { gap: 1, duration: 0.35 }, t); say('tick', t); t += 0.55
    }
    if (g.spec.pad >= 4) { tl.to(g.pose, { wrap: 1, duration: 0.34 * pace, ease: 'power2.out' }, t); say('wrap', t); t += 0.16 * pace }
    tl.to(g.pose, { y: rim + (p.dz / 2) * U + 0.5, duration: 0.5 * pace, ease: 'power2.out' }, t)
    tl.to(g.pose, { x: s.x, z: s.z, r: 1, duration: 0.68 * pace, ease: 'power2.inOut' }, t + 0.08 * pace)
    tl.to(rig.pose, { xray: 1, duration: 0.5 }, t + 0.1)
    tl.to(g.pose, { y: s.y, duration: 0.44 * pace, ease: 'power2.in' }, t + 0.72 * pace)
    const land = t + 1.16 * pace
    say('drop', land)
    if (act.free === p.uid) tl.to(fx, { gap: 0, duration: 0.3 }, land)
    steps.push({ id: 'item', at: start, end: land, uid: p.uid, productId: p.productId, ...(p.turn[2] !== 2 ? { way: 'edge' as const } : p.turn[0] !== 0 ? { way: 'across' as const } : {}) })
    t = land - 0.12 * pace
  }

  // ── look at the air you were about to pay for ─────────────────────────────
  const willCut = plan.cutTo !== null
  const alreadyCut = rig.pose.trim > 0.5 && rig === old
  const topMm = Math.max(...plan.placements.map((p) => p.z + p.dz))
  const bands = bandsFor(carton.outer, plan.bill.actual, act.courier, carton.outer.h + 14)
  tl.call(() => {}, undefined, at())
  t = at() + 0.1
  const reveal = () => { stage.ruler.setBands(bands, carton.outer.h + 14); stage.truth = { actual: plan.bill.actual, courier: act.courier, outer: carton.outer, min: plan.minOuterH, max: carton.outer.h, airTop: topMm, airMl: plan.air } }
  tl.call(reveal, undefined, t)
  if (!old) reveal()
  if (canStay) { stage.fx.swap = 1; while (stage.rigs.length > 1) stage.dropRig(stage.rigs[0]!) }
  if (!alreadyCut) {
    const from = t
    cam(t, 1.1, 0.52, 0.27, [...boxPts(carton.outer, H, 0, 0, 0.32), ...rulerPts(carton.outer, H + 0.14, 0.52)])
    tl.to(fx, { ruler: 1, duration: 0.55, ease: 'power3.out' }, t + 0.15).to(fx, { dims: 1, duration: 0.55, ease: 'power3.out' }, t + 0.25); say('tick', t + 0.3)
    if (willCut) { tl.to(fx, { air: 1, duration: 0.55 }, t + 0.45); t += 2.0 } else t += 1.1
    steps.push({ id: 'look', at: from, end: t })
  } else tl.to(fx, { ruler: 1, dims: 1, duration: 0.5, ease: 'power3.out' }, t)

  // ── cut and close ─────────────────────────────────────────────────────────
  const p = rig.pose
  if (willCut && !alreadyCut) {
    const from = t
    cam(t, 0.7, 0.68, 0.36, [...boxPts(carton.outer, H + W / 2, 0, 0, 0.24), ...rulerPts(carton.outer, H, 0.68)])
    tl.to(p, { flapMinor: 0, flapMajor: 0, duration: 0.45 }, t).to(p, { xray: 0.55, duration: 0.45 }, t); say('fold', t + 0.1)
    t += 0.5
    tl.set(p, { h: plan.cutTo! }, t)
    tl.to(p, { slit: 1, duration: 2.0, ease: 'none' }, t); for (let i = 0; i < 4; i++) say('cut', t + i * 0.435)
    tl.to(fx, { air: 0.5, duration: 0.6 }, t)
    t += 2.05
    tl.to(p, { trim: 1, duration: 0.5, ease: 'power2.in' }, t); say('slide', t)
    steps.push({ id: 'cut', at: from, end: t + 0.3 })
    t += 0.34
  }
  const fold = t
  if (willCut || alreadyCut) {
    const dest = plan.cutTo ?? p.h
    if (alreadyCut) tl.to(p, { h: dest, duration: 0.3 }, t)
    tl.to(p, { foldMinor: 1, duration: 0.5 }, t).to(p, { foldMajor: 1, duration: 0.55 }, t + 0.24)
    tl.to(fx, { lid: dest, duration: 0.85, ease: 'power2.inOut' }, t).to(fx, { air: 0, duration: 0.7 }, t)
  } else {
    tl.to(p, { flapMinor: 1, duration: 0.5 }, t).to(p, { flapMajor: 1, duration: 0.55 }, t + 0.24)
    tl.to(fx, { lid: carton.outer.h, duration: 0.4 }, t).to(fx, { air: 0, duration: 0.5 }, t)
  }
  tl.to(p, { xray: 0, duration: 0.5 }, t + 0.1); say('fold', t + 0.3); say('fold', t + 0.62)
  cam(t, 1.6, HOME.az, HOME.el, homePts(plan, carton))
  t += 0.86
  steps.push({ id: 'close', at: fold, end: t })
  const seal = t
  tl.to(p, { tape: 1, duration: 0.6, ease: 'power1.inOut' }, t); say('tape', t)
  tl.to(p, { label: 1, duration: 0.42, ease: 'power3.in' }, t + 0.5); say('slap', t + 0.9)
  steps.push({ id: 'label', at: seal, end: t + 0.95 })
  tl.to({}, { duration: 0.15 }, at())
  return { tl, steps }
}
