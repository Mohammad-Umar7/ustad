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

class Side {
  readonly group = new THREE.Group()
  readonly upper = new THREE.Group()
  readonly flap = new THREE.Group()
  readonly bottom = new THREE.Group()
  private wall: Panel; private a1: Panel; private a2: Panel; private b1: Panel; private b2: Panel; private under: Panel
  private ink: Ink; private inkUp: Ink; private inkWaste: Ink
  readonly mats: THREE.MeshStandardMaterial[]
  private wasteMats: THREE.MeshStandardMaterial[]
  private edge: THREE.LineBasicMaterial
  constructor(private c: Carton, readonly len: number, readonly major: boolean, wide: boolean) {
    const mk = () => { const b = board(); return [b.side, b.side, b.cut, b.cut, b.face, b.face] }
    const mats = mk(), waste = mk(), floor = mk()
    const { w, h } = c.outer
    const print = new THREE.MeshStandardMaterial({ map: boxPrint(len, h, `${c.outer.l / 10} × ${w / 10} × ${h / 10} cm   3 ply`, wide), transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })
    this.mats = [...new Set(mats), print]
    this.wasteMats = [...new Set(waste)]
    this.edge = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0 })
    const p = (m: THREE.Material[]) => new Panel(c.wall, m, this.edge)
    this.wall = p(mats); this.under = p(floor); this.a1 = p(mats); this.b1 = p(mats); this.a2 = p(waste); this.b2 = p(waste)
    this.ink = new Ink(print, h); this.inkUp = new Ink(print, h); this.inkWaste = new Ink(print, h)
    this.group.add(this.wall.mesh, this.ink.mesh, this.bottom, this.upper)
    this.upper.add(this.a1.mesh, this.inkUp.mesh, this.a2.mesh, this.inkWaste.mesh, this.flap)
    this.flap.add(this.b1.mesh, this.b2.mesh)
    this.bottom.add(this.under.mesh)
  }
  update(p: CartonPose, show: number) {
    const { c } = this
    const H = c.outer.h, F = c.outer.w / 2, t = c.wall
    const len = this.major ? this.len : this.len - 2 * t
    const h = Math.min(p.h, H), d = H - h, S = d + F
    const keep = p.trim > 0 || p.slit > 0 ? Math.min(S, this.major ? F : Math.min(S, c.outer.l / 2)) : S
    const under = this.major ? 0 : t
    const flapW = len - (this.major ? 0 : 1)

    this.wall.set(len, 0, h - under)
    this.ink.set(len, 0, h - under)
    this.upper.position.y = (h - under) * U
    this.a1.set(flapW, h, h + Math.min(keep, d))
    this.inkUp.set(flapW, h, h + Math.min(keep, d))
    this.a2.set(flapW, h + Math.min(keep, d), H, 1, Math.min(keep, d))
    this.inkWaste.set(flapW, h + Math.min(keep, d), H, Math.min(keep, d))
    this.flap.position.y = d * U
    const bk = Math.max(0, keep - d)
    this.b1.set(flapW, H, H + bk)
    this.b2.set(flapW, H + bk, H + F, 1, bk)

    const fold = this.major ? p.foldMajor : p.foldMinor, flap = this.major ? p.flapMajor : p.flapMinor
    this.upper.rotation.x = -HALF * fold
    this.flap.rotation.x = flap >= 0 ? -HALF * flap : -flap * 2.45
    // Offcuts lift away and vanish.
    const w = p.trim
    for (const m of [this.a2.mesh, this.b2.mesh, this.inkWaste.mesh]) { m.position.set(0, w * 1.1, w * w * 0.9); m.rotation.x = w * 0.7; if (w >= 0.999) m.visible = false }

    this.under.set(flapW, 0, F, -1)
    this.bottom.position.y = under * U
    this.bottom.rotation.x = HALF * (this.major ? p.botMajor : p.botMinor)

    const o = 1 - (1 - 0.1) * show
    for (const m of this.mats) { m.opacity = o; m.depthWrite = o > 0.6 && !m.polygonOffset }
    for (const m of this.wasteMats) { m.opacity = (1 - w) * o; m.depthWrite = o > 0.6 && w < 0.4 }
    this.edge.opacity = 0.42 * show
    const solid = o > 0.6
    for (const m of [this.wall, this.a1, this.b1]) m.mesh.castShadow = solid
  }
  paint(tint: THREE.Color) { for (const m of this.mats) m.emissive.copy(tint) }
}

export class CartonRig {
  readonly group = new THREE.Group()
  readonly body = new THREE.Group()
  readonly pose: CartonPose
  private sides: Side[]
  private slits: THREE.Mesh[] = []
  private scores: THREE.Mesh[] = []
  readonly knife = makeKnife()
  private tape: THREE.Group
  private tapeTop: THREE.Mesh; private tapeEnds: THREE.Mesh[]
  readonly label: THREE.Mesh
  readonly labelMat: THREE.MeshStandardMaterial

  constructor(readonly spec: Carton) {
    this.pose = flatPose(spec)
    const { l, w } = spec.outer
    this.sides = [new Side(spec, l, true, true), new Side(spec, w, false, false), new Side(spec, l, true, true), new Side(spec, w, false, false)]
    this.body.add(...this.sides.map((s) => s.group))
    this.group.add(this.body)

    const line = new THREE.MeshBasicMaterial({ color: ORANGE, toneMapped: false })
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1, 0.022), line); s.visible = false
      this.slits.push(s); this.body.add(s)
    }
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(1, 0.022, 0.022), line); s.visible = false
      this.scores.push(s); this.body.add(s)
    }
    this.body.add(this.knife)

    const tapeMat = new THREE.MeshPhysicalMaterial({ color: '#a9793f', roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.25, transparent: true, opacity: 0.86, polygonOffset: true, polygonOffsetFactor: -3 })
    this.tape = new THREE.Group()
    this.tapeTop = new THREE.Mesh(new THREE.BoxGeometry(1, 0.004, 0.48), tapeMat)
    this.tapeEnds = [0, 1].map(() => new THREE.Mesh(new THREE.BoxGeometry(0.004, 1, 0.48), tapeMat))
    this.tape.add(this.tapeTop, ...this.tapeEnds)
    for (const m of [this.tapeTop, ...this.tapeEnds]) m.receiveShadow = true
    this.body.add(this.tape)

    this.labelMat = new THREE.MeshStandardMaterial({ roughness: 0.55, transparent: true, polygonOffset: true, polygonOffsetFactor: -4 })
    this.label = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.7), this.labelMat)
    this.label.receiveShadow = true
    this.body.add(this.label)
    this.update(new THREE.Vector3(1, 0.6, 1))
  }

  /** `eye` is the direction from the carton to the camera; walls facing it are the ones that turn to glass. */
  update(eye: THREE.Vector3) {
    const p = this.pose, { l: L, w: W, h: H } = this.spec.outer, t = this.spec.wall
    this.group.visible = p.show > 0.5
    if (!this.group.visible) return
    this.group.position.set(p.x, p.y + 0.008, p.z)
    this.group.rotation.set(p.tilt, p.yaw, 0)
    const th = THREE.MathUtils.lerp(0.035, HALF, p.open)
    const vx = W * Math.cos(th), vz = W * Math.sin(th)
    const A = [-L / 2 - vx / 2, vz / 2] as const, B = [L / 2 - vx / 2, vz / 2] as const
    const C = [L / 2 + vx / 2, -vz / 2] as const, D = [-L / 2 + vx / 2, -vz / 2] as const
    const place = (s: Side, a: readonly [number, number], b: readonly [number, number], r: number) => {
      s.group.position.set(((a[0] + b[0]) / 2) * U, 0, ((a[1] + b[1]) / 2) * U); s.group.rotation.y = r
      const nx = Math.sin(r + p.yaw), nz = Math.cos(r + p.yaw)
      const facing = THREE.MathUtils.smoothstep(nx * eye.x + nz * eye.z, -0.02, 0.3)
      s.update(p, p.xray * facing)
    }
    place(this.sides[0]!, A, B, 0); place(this.sides[1]!, B, C, th)
    place(this.sides[2]!, C, D, Math.PI); place(this.sides[3]!, D, A, Math.PI + th)

    // Knife work: one corner after another, then the fold line lights up all round.
    const cutting = p.slit > 0 && p.slit < 1
    const corners = [[L / 2, W / 2], [L / 2, -W / 2], [-L / 2, -W / 2], [-L / 2, W / 2]] as const
    const topY = H + W / 2, run = topY - p.h
    this.slits.forEach((s, i) => {
      const k = THREE.MathUtils.clamp(p.slit * 4.6 - i, 0, 1)
      s.visible = k > 0 && p.trim < 0.02
      s.scale.y = Math.max(0.001, run * k * U)
      s.position.set(corners[i]![0] * U, (topY - (run * k) / 2) * U, corners[i]![1] * U)
    })
    const score = THREE.MathUtils.clamp(p.slit * 4.6 - 3.9, 0, 1)
    this.scores.forEach((s, i) => {
      const along = i % 2 === 0
      s.visible = score > 0 && p.trim < 0.98 && p.foldMajor < 0.5
      s.scale.x = Math.max(0.001, (along ? L : W) * U * score)
      s.rotation.y = along ? 0 : HALF
      s.position.set((i === 1 ? L / 2 : i === 3 ? -L / 2 : 0) * U, p.h * U, (i === 0 ? W / 2 : i === 2 ? -W / 2 : 0) * U)
    })
    this.knife.visible = cutting && p.slit * 4.6 < 4.05
    if (this.knife.visible) {
      const f = Math.min(p.slit * 4.6, 3.999), i = Math.floor(f), k = f - i
      const [cx, cz] = corners[i]!
      const lift = k > 0.86 ? (k - 0.86) / 0.14 : 0
      const nxt = corners[(i + 1) % 4]!
      const out = 0.03 + lift * 0.4
      const x = THREE.MathUtils.lerp(cx, nxt[0], i < 3 ? lift * 0.6 : 0), z = THREE.MathUtils.lerp(cz, nxt[1], i < 3 ? lift * 0.6 : 0)
      this.knife.position.set(x * U + Math.sign(cx) * out, (topY - run * Math.min(1, k / 0.86) * (1 - lift)) * U, z * U + Math.sign(cz) * out)
      this.knife.rotation.set(0, Math.atan2(Math.sign(cx), Math.sign(cz)), 0)
    }

    const top = p.h * U
    const tl = L * U * p.tape
    this.tape.visible = p.tape > 0.001
    this.tapeTop.scale.x = Math.max(0.001, tl); this.tapeTop.position.set(-(L * U) / 2 + tl / 2, top + 0.004, 0)
    const end = Math.min(45, p.h * 0.55) * U
    this.tapeEnds.forEach((m, i) => {
      const k = THREE.MathUtils.clamp(i === 0 ? p.tape * 6 : (p.tape - 0.92) / 0.08, 0, 1)
      m.visible = k > 0; m.scale.y = Math.max(0.001, end * k)
      m.position.set((i === 0 ? -1 : 1) * ((L / 2) * U + 0.004), top - (end * k) / 2, 0)
    })
    this.label.visible = p.label > 0.001
    const k = p.label
    this.label.position.set(L * U * 0.2, top + 0.012 + (1 - k) * 1.5, W * U * 0.5 - 0.42)
    this.label.rotation.set(-HALF + (1 - k) * 0.7, 0, 0.035 + (1 - k) * 0.35)
    const ls = Math.min(1, (W * U * 0.5 - 0.1) / 0.72)
    this.label.scale.setScalar(ls)
    this.label.position.z = W * U * 0.5 - 0.35 * ls - 0.05
    this.labelMat.opacity = Math.min(1, k * 2.5)
    void t
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
        o.geometry.dispose()
        for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.MeshStandardMaterial[]) { if (m.map && !m.map.userData.shared) m.map.dispose(); m.dispose() }
      }
    })
  }
}

function makeKnife() {
  const g = new THREE.Group()
  const steel = new THREE.MeshStandardMaterial({ color: '#dfe3e6', metalness: 0.95, roughness: 0.22 })
  const grip = new THREE.MeshStandardMaterial({ color: '#26241f', roughness: 0.55 })
  const accent = new THREE.MeshStandardMaterial({ color: '#f2b705', roughness: 0.5 })
  const shape = new THREE.Shape(); shape.moveTo(-0.045, 0); shape.lineTo(0.05, 0.11); shape.lineTo(0.05, 0.42); shape.lineTo(-0.045, 0.42); shape.closePath()
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: false }), steel)
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 1.0, 6, 14), grip); body.position.set(0.002, 0.96, 0); body.scale.z = 0.62
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.035), accent); slide.position.set(0.004, 0.86, 0.05)
  for (const m of [blade, body, slide]) m.castShadow = true
  const tilt = new THREE.Group(); tilt.add(blade, body, slide); tilt.rotation.set(0.62, HALF, 0, 'YXZ')
  g.add(tilt); g.visible = false
  return g
}
