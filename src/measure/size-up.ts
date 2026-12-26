import type { Seen } from '../shared/wire.js'
import { better, closer, noteCut, read, type Reading, zoomOut } from './read.js'
import type { Pixels } from './snap.js'

type Part = readonly [number, number, number, number]
export interface Eyes {
  /** The careful look, at the whole photo or at one part of it. */
  careful(part?: Part): Promise<Seen>
  /** A quicker first look, if there is one. */
  quick(): Promise<Seen | null>
}
export interface Sized { seen: Seen; got: Reading | null; cut: boolean; closer: boolean }

/** From one photo to a size: a quick look to show something, a careful one to trust, and a closer one only if needed. */
export async function sizeUp(px: Pixels, eyes: Eyes, on: { quick?(s: Seen, r: Reading): void; closer?(): void } = {}): Promise<Sized> {
  const { width: w, height: h } = px, see = (s: Seen) => (noteCut(s) ? null : read(s, px))
  let settled = false
  const fast = eyes.quick().then((s) => {
    const r = s && see(s); if (!s || !r) return null
    if (r.sure && !settled) on.quick?.(s, r)
    return { s, r }
  }).catch(() => null)
  try {
    let seen: Seen
    try { seen = await eyes.careful() } catch (e) { const q = await fast; if (!q) throw e; return { seen: q.s, got: q.r, cut: false, closer: false } }
    if (noteCut(seen)) return { seen, got: null, cut: true, closer: false }
    let got = see(seen)
    if (!got?.sure) { const q = await fast; if (q && better(got, q.r) === q.r) { got = q.r; seen = { ...seen, shape: q.s.shape } } }
    // Still not convinced? Go closer before asking the seller to fix it.
    const part = got && !got.sure ? closer(seen, w, h) : null
    if (part) {
      on.closer?.()
      const again = await eyes.careful(part).catch(() => null)
      if (again) got = better(got, read({ ...zoomOut(again, part, w, h), shape: seen.shape }, px))
    }
    return { seen, got, cut: false, closer: !!part }
  } finally { settled = true }
}
