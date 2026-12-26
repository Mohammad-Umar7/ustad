import * as THREE from 'three'
import type { Dims } from '../engine/types'
import { U } from './materials'

/** Where the camera looks from, what it looks at, and how much has to fit around that. */
export interface Shot { az: number; el: number; x: number; y: number; z: number; rw: number; rh: number }

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
export const rightOf = (az: number) => v(Math.cos(az), 0, -Math.sin(az))

/** The smallest shot from this direction that holds every point. */
export function frame(az: number, el: number, pts: THREE.Vector3[], pad = 0.12): Shot {
  const eye = v(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), right = rightOf(az), up = eye.clone().cross(right)
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const p of pts) [p.dot(right), p.dot(up), p.dot(eye)].forEach((q, i) => { lo[i] = Math.min(lo[i]!, q); hi[i] = Math.max(hi[i]!, q) })
  const mid = lo.map((q, i) => (q + hi[i]!) / 2) as [number, number, number]
  // Near corners look bigger than the middle does. Allow for it.
  const near = 1 + (hi[2]! - lo[2]!) * 0.022
  const at = right.multiplyScalar(mid[0]).add(up.multiplyScalar(mid[1])).add(eye.multiplyScalar(mid[2]))
  return { az, el, x: at.x, y: at.y, z: at.z, rw: ((hi[0]! - lo[0]!) / 2) * near + pad, rh: ((hi[1]! - lo[1]!) / 2) * near + pad }
}

/** Corners of a box standing on the table. `spill` is how far open flaps lean out. */
export function boxPts(o: Dims, top: number, cx = 0, cz = 0, spill = 0): THREE.Vector3[] {
  const l = (o.l / 2) * U + spill, w = (o.w / 2) * U + spill
  return [-l, l].flatMap((x) => [-w, w].flatMap((z) => [0, top].map((y) => v(cx + x, y, cz + z))))
}

/** The price ruler and its handle, which stand to the camera's right. */
export function rulerPts(o: Dims, top: number, az: number): THREE.Vector3[] {
  const r = rightOf(az)
  const c = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => v((a! * o.l * U) / 2, 0, (b! * o.w * U) / 2)).reduce((m, p) => (p.dot(r) > m.dot(r) ? p : m))
  const end = c.clone().addScaledVector(r, 1.5)
  return [end, end.clone().setY(top)]
}
