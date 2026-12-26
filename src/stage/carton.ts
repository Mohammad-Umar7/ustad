import * as THREE from 'three'
import type { Carton } from '../engine/types'
import { board, boxPrint, INK, KRAFT_TILE, ORANGE, U } from './materials'

/** Everything about the carton that can move. The rig is a pure function of this. */
export interface CartonPose {
  x: number; y: number; z: number
  tilt: number; yaw: number
  /** 0 = flattened the way cartons are delivered, 1 = square. */
  open: number
  botMinor: number; botMajor: number
  /** −1 folded back outside, 0 straight up, 1 shut. */
  flapMinor: number; flapMajor: number
  /** Outside height where the walls stop and the lid begins, mm. */
  h: number
  /** 0 up, 1 folded in. Only used once the carton has been cut. */
  foldMinor: number; foldMajor: number
  slit: number; trim: number
  tape: number; label: number
  xray: number
  /** Off the table entirely until it is needed. */
  show: number
}

export const flatPose = (c: Carton): CartonPose => ({
  x: 0, y: 0, z: 0, tilt: 0, yaw: 0, open: 0, botMinor: 0, botMajor: 0, flapMinor: 0, flapMajor: 0, h: c.outer.h,
  foldMinor: 0, foldMajor: 0, slit: 0, trim: 0, tape: 0, label: 0, xray: 0, show: 1,
})

const HALF = Math.PI / 2

/** A piece of corrugated board that can change size without its texture stretching. */
class Panel {
  readonly mesh: THREE.Mesh
  readonly edges: THREE.LineSegments
  private geo = new THREE.BoxGeometry(1, 1, 1)
  private line = new THREE.BufferGeometry()
  private base: Float32Array
  private last = ''
  constructor(private t: number, mats: THREE.Material[], edge: THREE.Material) {
    this.base = (this.geo.attributes.position!.array as Float32Array).slice()
    this.mesh = new THREE.Mesh(this.geo, mats)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.line.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3))
    this.edges = new THREE.LineSegments(this.line, edge)
    this.mesh.add(this.edges)
  }
  /** `w` across, from `y0` to `y1` along the strip, all mm. `dir` is −1 for a flap that hangs down. */
  set(w: number, y0: number, y1: number, dir: 1 | -1 = 1, local0 = 0) {
    const len = y1 - y0
    this.mesh.visible = len > 0.05
    const key = `${w.toFixed(2)}|${y0.toFixed(2)}|${y1.toFixed(2)}|${dir}|${local0.toFixed(2)}`
    if (!this.mesh.visible || key === this.last) return
    this.last = key
    const pos = this.geo.attributes.position!, uv = this.geo.attributes.uv!
    const t = this.t
    for (let i = 0; i < 24; i++) {
      const bx = this.base[i * 3]!, by = this.base[i * 3 + 1]!, bz = this.base[i * 3 + 2]!
      const x = bx * w, y = local0 + (dir > 0 ? (by + 0.5) * len : (by - 0.5) * len), z = (bz - 0.5) * t
      pos.setXYZ(i, x * U, y * U, z * U)
      const face = Math.floor(i / 4), strip = dir > 0 ? y0 + (by + 0.5) * len : y0 + (0.5 - by) * len
      if (face >= 4) uv.setXY(i, (x + w / 2) / KRAFT_TILE, strip / KRAFT_TILE)
      else if (face >= 2) uv.setXY(i, x / 7, bz + 0.5)
      else uv.setXY(i, bz + 0.5, strip / KRAFT_TILE)
    }
    pos.needsUpdate = uv.needsUpdate = true
    this.geo.computeBoundingSphere()
    const a = local0 * U, b = (local0 + dir * len) * U, hw = (w / 2) * U
    const lp = this.line.attributes.position as THREE.BufferAttribute
    lp.set([-hw, a, 0, hw, a, 0, hw, a, 0, hw, b, 0, hw, b, 0, -hw, b, 0, -hw, b, 0, -hw, a, 0]); lp.needsUpdate = true
    this.line.computeBoundingSphere()
  }
}

/** Printed ink, floating a hair above the board, cut wherever the board is cut. */
class Ink {
  readonly mesh: THREE.Mesh
  private geo = new THREE.PlaneGeometry(1, 1)
  constructor(mat: THREE.Material, private total: number) {
    this.mesh = new THREE.Mesh(this.geo, mat)
    this.mesh.renderOrder = 2
  }
  set(w: number, y0: number, y1: number, local0 = 0) {
    this.mesh.visible = y1 - y0 > 0.05
    const p = this.geo.attributes.position!, uv = this.geo.attributes.uv!
    for (let i = 0; i < 4; i++) {
      const right = i % 2, top = i < 2 ? 1 : 0
      p.setXYZ(i, (right - 0.5) * w * U, (local0 + top * (y1 - y0)) * U, 0.35 * U)
      uv.setXY(i, right, (top ? y1 : y0) / this.total)
    }
    p.needsUpdate = uv.needsUpdate = true
    this.geo.computeBoundingSphere()
  }
}
