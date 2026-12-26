/**
 * How big is it? From one photo with a ₹500 note lying next to the thing.
 *
 * The vision model only points at corners. The size comes from geometry: every ₹500 note is
 * 150 × 66 mm, so its four corners tell us where the camera was, and then we look for the one
 * upright box on the same table whose corners land where the photo shows them.
 */
export type Pt = [number, number]
/** Points are fractions of the photo's longer side, measured from the photo's centre. x right, y down. */
export interface Marks {
  /** The note's four corners, in order around it. */
  ref: Pt[]
  /** Real size of the note, long side first, in mm. */
  real: readonly [number, number]
  /** The four top corners, in order around the lid. Null when a mark is not to be trusted. */
  top: (Pt | null)[]
  /** Where each of those corners meets the table. Null when the thing itself hides it. */
  foot: (Pt | null)[]
}
export interface Size { l: number; w: number; h: number }
export interface Found { size: Size; /** All eight corners, for drawing. */ top: Pt[]; foot: Pt[]; /** How far the drawn box is from the marks, in thousandths of the photo. */ off: number; focal: number; p: number[] }

export const REAL = { 500: [150, 66], card: [85.6, 53.98], a4: [297, 210] } as const
const sheet = ([l, w]: readonly [number, number]): Pt[] => [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]]
/** A phone's main camera is close to a 26 mm lens. People do zoom, so this is a hint, not a rule. */
const FOCAL = 0.75, FOCAL_SPREAD = 0.45
/** How well a fingertip or a model places a corner, as a fraction of the photo. */
const BLUR = 0.004

type V = number[]
const area = (p: readonly Pt[]) => p.reduce((s, [x, y], i) => { const n = p[(i + 1) % p.length]!; return s + x * n[1] - n[0] * y }, 0)

/** p: 0 log focal, 1-3 camera angles, 4-6 where the note is, 7-8 where the box is, 9 its turn, 10-12 log sizes. */
const eye = (p: V) => {
  const f = Math.exp(p[0]!), [ca, sa, cb, sb, cc, sc] = [Math.cos(p[1]!), Math.sin(p[1]!), Math.cos(p[2]!), Math.sin(p[2]!), Math.cos(p[3]!), Math.sin(p[3]!)] as [number, number, number, number, number, number]
  // Table: x, y on it (y towards the viewer) and z up. Spin on the table, tip the camera down, roll it.
  return (x: number, y: number, z: number): Pt => {
    const x1 = cc * x - sc * y, y1 = sc * x + cc * y
    const up = ca * y1 - sa * z, far = -sa * y1 - ca * z
    const x2 = cb * x1 - sb * up, y2 = sb * x1 + cb * up
    const d = Math.max(20, far + p[6]!)
    return [(f * (x2 + p[4]!)) / d, (f * (y2 + p[5]!)) / d]
  }
}
const corners = (p: V): [number, number][] => {
  const c = Math.cos(p[9]!), s = Math.sin(p[9]!), l = Math.exp(p[10]!) / 2, w = Math.exp(p[11]!) / 2
  return ([[-l, -w], [l, -w], [l, w], [-l, w]] as const).map(([a, b]) => [p[7]! + c * a - s * b, p[8]! + s * a + c * b])
}

/** Damped least squares with a numeric slope. Small enough to run on every drag. */
function settle(p0: V, errs: (p: V) => V, free: number[], rounds: number): { p: V; cost: number } {
  let p = p0.slice(), r = errs(p), cost = r.reduce((s, v) => s + v * v, 0), damp = 1e-2
  for (let k = 0; k < rounds; k++) {
    const J = free.map((i) => { const q = p.slice(), e = 1e-5 * Math.max(1, Math.abs(p[i]!)); q[i]! += e; return errs(q).map((v, j) => (v - r[j]!) / e) })
    const n = free.length
    let better = false
    for (let t = 0; t < 6 && !better; t++) {
      const A = J.map((a, i) => { const row = J.map((b) => a.reduce((s, v, j) => s + v * b[j]!, 0)); row[i]! += damp * (row[i]! + 1e-9); row.push(-a.reduce((s, v, j) => s + v * r[j]!, 0)); return row })
      for (let i = 0; i < n; i++) {
        let best = i
        for (let j = i + 1; j < n; j++) if (Math.abs(A[j]![i]!) > Math.abs(A[best]![i]!)) best = j
        ;[A[i], A[best]] = [A[best]!, A[i]!]
        const d = A[i]![i]! || 1e-12
        for (let j = 0; j < n; j++) if (j !== i) { const m = A[j]![i]! / d; for (let c = i; c <= n; c++) A[j]![c]! -= m * A[i]![c]! }
      }
      const q = p.slice(); free.forEach((i, a) => { q[i]! += A[a]![n]! / (A[a]![a]! || 1e-12) })
      const r2 = errs(q), c2 = r2.reduce((s, v) => s + v * v, 0)
      if (Number.isFinite(c2) && c2 < cost) { better = true; const done = cost - c2 < 1e-9 * cost; p = q; r = r2; cost = c2; damp = Math.max(1e-7, damp / 5); if (done) return { p, cost } } else damp *= 6
    }
    if (!better) break
  }
  return { p, cost }
}

const miss = (out: V, a: Pt, b: Pt, by = BLUR) => { out.push((a[0] - b[0]) / by, (a[1] - b[1]) / by) }
const lens = (p: V) => (p[0]! - Math.log(FOCAL)) / FOCAL_SPREAD
const clockwise = <T,>(p: T[], pts: readonly Pt[]) => (area(pts) < 0 ? [p[0]!, ...p.slice(1).reverse()] : p)

/** Where the camera was, from the note alone. Two answers, one for each way round it could lie. */
function cameras(card: Pt[], real: readonly [number, number]) {
  const mid = card.reduce((s, c) => [s[0] + c[0] / 4, s[1] + c[1] / 4] as Pt, [0, 0] as Pt), size = Math.sqrt(Math.abs(area(card)) / 2)
  const flat = sheet(real), out: { p: V; cost: number }[] = []
  for (const turn of [0, 1]) {
    const seen = turn ? [...card.slice(1), card[0]!] : card
    const errs = (p: V) => { const at = eye(p), r: V = [lens(p)]; flat.forEach(([x, y], i) => miss(r, at(x, y, 0), seen[i]!)); return r }
    let best = { p: [] as V, cost: Infinity }
    for (const tip of [0.35, 0.8, 1.2]) for (let k = 0; k < 6; k++) {
      const d = (FOCAL * Math.sqrt(real[0] * real[1]) * Math.sqrt(Math.cos(tip))) / size
      const got = settle([Math.log(FOCAL), tip, 0, (k * Math.PI) / 3, (mid[0] * d) / FOCAL, (mid[1] * d) / FOCAL, d, 0, 0, 0, 0, 0, 0], errs, [1, 2, 3, 4, 5, 6], 14)
      // The camera has to be above the table.
      if (got.cost < best.cost && Math.cos(got.p[1]!) > 0.05 && Math.sin(got.p[1]!) > -0.2) best = got
    }
    out.push(best)
  }
  return out.filter((o) => Number.isFinite(o.cost))
}

/** The spot on the table behind a point of the photo. */
const onTable = (p: V, at: Pt): Pt => {
  const see = eye(p), q = settle([0, 0], ([x, y]) => { const s = see(x!, y!, 0); return [(s[0] - at[0]) / BLUR, (s[1] - at[1]) / BLUR] }, [0, 1], 25).p
  return [q[0]!, q[1]!]
}

const answer = (p: V, off: number): Found => {
  const at = eye(p), c = corners(p), [l, w, h] = [Math.exp(p[10]!), Math.exp(p[11]!), Math.exp(p[12]!)] as [number, number, number]
  // Start the ring so its first edge is a long one.
  const ring = l >= w ? c : [...c.slice(1), c[0]!]
  return { size: { l: Math.max(l, w), w: Math.min(l, w), h }, top: ring.map(([x, y]) => at(x, y, h)), foot: ring.map(([x, y]) => at(x, y, 0)), off, focal: Math.exp(p[0]!), p }
}

/** Without one bottom corner there is no telling how tall a thing is. */
const enough = (m: Marks) => m.foot.some(Boolean) && m.top.filter(Boolean).length + m.foot.filter(Boolean).length >= 5 && m.top.filter(Boolean).length >= 3

const tidy = (m: Marks) => {
  const known = m.top.filter((p): p is Pt => !!p), card = clockwise(m.ref, m.ref)
  if (card.length !== 4 || m.top.length !== 4 || !enough(m) || Math.abs(area(card)) < 1e-4 || Math.abs(area(known)) < 1e-5) return null
  return { card, known, top: clockwise(m.top, known), foot: clockwise(m.foot, known), flat: sheet(m.real) }
}
type Tidy = NonNullable<ReturnType<typeof tidy>>
const errors = ({ top, foot, flat }: Tidy, mine: Pt[]) => (p: V) => {
  const at = eye(p), r: V = [lens(p)], c = corners(p), h = Math.exp(p[12]!)
  flat.forEach(([x, y], i) => miss(r, at(x, y, 0), mine[i]!))
  c.forEach(([x, y], i) => { const t = top[i], f = foot[i]; if (t) miss(r, at(x, y, h), t); if (f) miss(r, at(x, y, 0), f) })
  return r
}
const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
const offBy = (cost: number, t: Tidy) => Math.sqrt(cost / (8 + (t.known.length + t.foot.filter(Boolean).length) * 2)) * BLUR * 1000

function fit(m: Marks, guess: Size = { l: 180, w: 120, h: 80 }): Found | null {
  const t = tidy(m); if (!t) return null
  const { card, known, foot } = t, seen = foot.findIndex(Boolean)
  let best = { p: [] as V, cost: Infinity }
  for (const cam of cameras(card, m.real)) for (const turn of [0, 1]) {
    const errs = errors(t, turn ? [...card.slice(1), card[0]!] : card), mid = onTable(cam.p, seen >= 0 ? foot[seen]! : known[0]!)
    for (let k = 0; k < 8; k++) {
      const p = cam.p.slice(); p[7] = mid[0]; p[8] = mid[1]; p[9] = (k * Math.PI) / 4; p[10] = Math.log(guess.l); p[11] = Math.log(guess.w); p[12] = Math.log(guess.h)
      const a = settle(p, errs, [7, 8, 9, 10, 11, 12], 12)
      if (a.cost > best.cost * 40) continue
      const b = settle(a.p, errs, ALL, 30)
      if (b.cost < best.cost && Math.cos(b.p[1]!) > 0.05) best = b
    }
  }
  return Number.isFinite(best.cost) ? answer(best.p, offBy(best.cost, t)) : null
}

/** One corner was dragged a little: carry on from the last answer instead of starting over. */
export function nudge(m: Marks, last: Found): Found | null {
  const t = tidy(m); if (!t) return null
  let best = { p: [] as V, cost: Infinity }
  for (const turn of [0, 1]) { const got = settle(last.p, errors(t, turn ? [...t.card.slice(1), t.card[0]!] : t.card), ALL, 10); if (got.cost < best.cost) best = got }
  return Number.isFinite(best.cost) && offBy(best.cost, t) < 30 ? answer(best.p, offBy(best.cost, t)) : measure(m)
}

/** Marks this far off (thousandths of the photo) mean one of them is on the wrong spot. */
export const SHAKY = 5

/** Size of a boxy thing, in mm. If the marks disagree, the odd one out is left out. */
export function measure(m: Marks, guess?: Size): Found | null {
  const all = fit(m, guess)
  if (!all || all.off < SHAKY) return all
  let best = all
  for (const side of ['foot', 'top'] as const) m[side].forEach((p, i) => {
    if (!p) return
    const less: Marks = { ...m, [side]: m[side].map((q, j) => (j === i ? null : q)) }
    if (!enough(less)) return
    const got = fit(less, all.size)
    if (got && got.off < best.off * 0.5) best = got
  })
  return best
}

/** Size of a round thing (mug, jar, bottle) from its outline: [left, top, right, bottom]. */
export function measureRound(ref: Pt[], real: readonly [number, number], [x0, y0, x1, y1]: [number, number, number, number], longer = 1, handle = 1, guess = { d: 80, h: 90 }): Found | null {
  const card = clockwise(ref, ref)
  if (card.length !== 4 || Math.abs(area(card)) < 1e-4) return null
  let best = { p: [] as V, cost: Infinity }
  for (const cam of cameras(card, real)) {
    const errs = (p: V) => {
      const at = eye(p), h = Math.exp(p[12]!), rad = Math.exp(p[10]!) / 2
      let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]
      for (let i = 0; i < 32; i++) for (const z of [0, h]) { const [x, y] = at(p[7]! + rad * Math.cos((i * Math.PI) / 16), p[8]! + rad * Math.sin((i * Math.PI) / 16), z); a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y) }
      return [(a - x0) / BLUR, (b - y0) / BLUR, (c - x1) / BLUR, (d - y1) / BLUR]
    }
    const p = cam.p.slice(), mid = onTable(cam.p, [(x0 + x1) / 2, y1 - (y1 - y0) * 0.15])
    p[7] = mid[0]; p[8] = mid[1]; p[10] = p[11] = Math.log(guess.d); p[12] = Math.log(guess.h)
    const got = settle(p, errs, [7, 8, 10, 12], 40)
    got.p[11] = got.p[10]!
    // Square to the photo, so the drawn box looks natural around it.
    got.p[9] = -got.p[3]!
    if (longer > 1.04) { const d = Math.exp(got.p[10]!), more = d * (Math.min(1.8, longer) - 1); got.p[10] = Math.log(d + more); got.p[7]! += handle * Math.cos(got.p[9]!) * more / 2; got.p[8]! += handle * Math.sin(got.p[9]!) * more / 2 }
    got.cost += cam.cost
    if (got.cost < best.cost) best = got
  }
  return Number.isFinite(best.cost) ? answer(best.p, Math.sqrt(best.cost / 12) * BLUR * 1000) : null
}
