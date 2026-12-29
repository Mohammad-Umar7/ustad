import gsap from 'gsap'
import * as THREE from 'three'
import type { Block } from '../engine/analyse'
import { bill } from '../engine/courier'
import type { Bill, Carton, Courier, Dims } from '../engine/types'
import { CartonRig } from './carton'
import type { Shot } from './frame'
import type { Good } from './goods'
import { CLASH, ORANGE, U } from './materials'
import { type Band, makeContact, makeMat, PriceRuler, studio } from './table'

export interface Fx { ruler: number; dims: number; air: number; clash: number; gap: number; lid: number; swap: number; twin: number }
export interface LivePrice { lid: number; outer: Dims; bill: Bill }

type LabelKind = 'dim' | 'lid' | 'air' | 'clash' | 'gap' | 'was' | 'ours'
interface Tag { el: HTMLDivElement; pos: THREE.Vector3; show: number; dx: number; dy: number }

const clamp = THREE.MathUtils.clamp

export class Stage {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 120)
  readonly renderer: THREE.WebGLRenderer
  readonly rigs: CartonRig[] = []
  readonly goods = new Map<string, Good>()
  readonly fx: Fx = { ruler: 0, dims: 0, air: 0, clash: 0, gap: 0, lid: 200, swap: 1, twin: 0 }
  readonly shot: Shot = { az: 0.6, el: 0.5, x: 0, y: 0.7, z: 0, rw: 3.4, rh: 1.9 }
  /** What the viewer has done on top of the directed camera. */
  private user = { az: 0, el: 0, zoom: 1 }
  private seen = { ...this.shot, zoom: 1 }
  readonly ruler = new PriceRuler()
  private contact = makeContact()
  private air: THREE.Mesh; private airTop: THREE.LineSegments
  private gap: THREE.LineSegments; private gapFill: THREE.Mesh
  private hits: THREE.Mesh[] = []
  private lines: THREE.Mesh[] = []
  private lidLine: THREE.Mesh
  private tags = new Map<string, Tag>()
  private insets = { l: 0, r: 0, t: 0, b: 0 }
  private size = { w: 1, h: 1 }
  private raf = 0
  private dirty = 4
  private last = 0
  private eye = new THREE.Vector3(1, 0.6, 1)
  private ray = new THREE.Raycaster()

  tl: gsap.core.Timeline | null = null
  /** Facts the price ruler needs. */
  truth: { actual: number; courier: Courier; outer: Dims; min: number; max: number; airTop: number; airMl: number } | null = null
  /** The same order the ordinary way, parked beside ours for comparison. */
  twin: { rig: CartonRig; text: string; ours: string } | null = null
  gapBlock: Block | null = null
  hitBlocks: Block[] = []
  clashText = ''
  canDrag = false
  /** Goods taken out of the order, still on screen until the next act starts. */
  leaving: string[] = []
  /** Null while the ruler is away: there is no lid to read a price from. */
  onLive: (p: LivePrice | null) => void = () => {}
  onDrag: (phase: 'start' | 'move' | 'end', lid: number) => void = () => {}
  onTime: (t: number, d: number) => void = () => {}
  airLabel: (litres: number) => string = (l) => `${l.toFixed(1)} L`

  constructor(private canvas: HTMLCanvasElement, private overlay: HTMLElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }))
    r.setClearColor(0x000000, 0)
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap
    this.scene.environment = studio(r); this.scene.environmentIntensity = 0.62
    const sun = new THREE.DirectionalLight('#fff0dc', 2.5)
    sun.position.set(-4.6, 8.5, 4.4); sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 })
    this.scene.add(sun, makeMat(), this.contact, this.ruler.group, this.ruler.grip)

    const orange = new THREE.MeshBasicMaterial({ color: ORANGE, toneMapped: false, transparent: true })
    this.air = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { a: { value: 0 }, c: { value: new THREE.Color(ORANGE) }, s: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader: 'varying vec3 p; uniform vec3 s; void main(){ p=(position+.5)*s; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 p; uniform float a; uniform vec3 c;
        void main(){ float d=(p.x-p.z+p.y)*7.; float w=fwidth(d); float l=1.-smoothstep(0.,w*1.3,abs(fract(d)-.5)); gl_FragColor=vec4(c,(.055+l*.24)*a);
        #include <colorspace_fragment>
        }`,
    }))
    this.air.renderOrder = 4; this.air.visible = false
    const edges = (c: string) => new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: c, transparent: true, toneMapped: false }))
    this.airTop = edges(ORANGE); this.gap = edges(ORANGE)
    this.gapFill = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, depthWrite: false, toneMapped: false }))
    this.gapFill.renderOrder = 5
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), orange.clone()); this.lines.push(m); this.scene.add(m) }
    this.lidLine = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), orange.clone())
    this.scene.add(this.air, this.airTop, this.gap, this.gapFill, this.lidLine)
    this.bindPointer()
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
    if (import.meta.env.DEV) (window as unknown as { stage: Stage }).stage = this
  }

  get rig() { return this.rigs.at(-1) ?? null }
  touch(n = 3) { this.dirty = Math.max(this.dirty, n) }

  resize(w: number, h: number, insets: { l: number; r: number; t: number; b: number }) {
    this.size = { w, h }; this.insets = insets
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, w < 700 ? 2 : 2))
    this.renderer.setSize(w, h, false)
    this.touch(10)
  }

  addRig(c: Carton) { const r = new CartonRig(c); this.rigs.push(r); this.scene.add(r.group); return r }
  dropRig(r: CartonRig) { const i = this.rigs.indexOf(r); if (i >= 0) this.rigs.splice(i, 1); this.scene.remove(r.group); r.dispose() }
  setTwin(c: Carton | null, text = '', ours = '') {
    if (this.twin) { this.scene.remove(this.twin.rig.group); this.twin.rig.dispose(); this.twin = null }
    if (c) { const rig = new CartonRig(c); this.scene.add(rig.group); this.twin = { rig, text, ours } }
    this.touch(6); return this.twin?.rig ?? null
  }
  /** Empties the table without any ceremony. */
  clear() {
    this.tl?.kill(); this.tl = null; this.leaving = []; this.setTwin(null)
    for (const uid of [...this.goods.keys()]) this.dropGood(uid)
    while (this.rigs.length) this.dropRig(this.rigs[0]!)
    Object.assign(this.fx, { ruler: 0, dims: 0, air: 0, clash: 0, gap: 0, twin: 0, swap: 1 }); this.hitBlocks = []; this.gapBlock = null
    this.touch(6)
  }
  addGood(g: Good) { this.goods.set(g.uid, g); this.scene.add(g.group) }
  dropGood(uid: string) { const g = this.goods.get(uid); if (g) { this.scene.remove(g.group); g.dispose(); this.goods.delete(uid) } }

  /** Forget whole turns, so the camera does not unwind after a spin. */
  settle() { this.seen.az = this.shot.az + this.user.az }
  /** Gives the camera back to the director. */
  recentre(d = 0.9) { gsap.to(this.user, { az: 0, el: 0, zoom: 1, duration: d, ease: 'power3.inOut', onUpdate: () => this.touch() }) }

  private bindPointer() {
    const c = this.canvas
    const active = new Map<number, { x: number; y: number }>()
    let mode: 'orbit' | 'lid' | null = null
    let pinch = 0
    let grabbed = 0
    const lidAt = (y: number) => {
      // The grip slides on a vertical line; follow the pointer in screen space.
      const p = this.ruler.group.position, a = new THREE.Vector3(p.x, 0, p.z), b = new THREE.Vector3(p.x, 1, p.z)
      const ya = this.toScreen(a).y, yb = this.toScreen(b).y
      return ((y - ya) / (yb - ya)) * 100
    }
    const over = (x: number, y: number) => {
      if (!this.canDrag || !this.ruler.grip.visible) return false
      this.ray.setFromCamera(new THREE.Vector2((x / this.size.w) * 2 - 1, -(y / this.size.h) * 2 + 1), this.camera)
      return this.ray.intersectObjects(this.ruler.grip.children, false).length > 0
    }
    c.addEventListener('pointerdown', (e) => {
      active.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); c.setPointerCapture(e.pointerId)
      if (active.size === 1) {
        mode = over(e.offsetX, e.offsetY) ? 'lid' : 'orbit'
        if (mode === 'lid') { grabbed = lidAt(e.offsetY) - this.fx.lid; this.onDrag('start', this.fx.lid) }
        c.style.cursor = 'grabbing'
      } else { mode = 'orbit'; pinch = 0 }
    })
    c.addEventListener('pointermove', (e) => {
      const was = active.get(e.pointerId)
      if (!was) { c.style.cursor = over(e.offsetX, e.offsetY) ? 'ns-resize' : 'grab'; return }
      const dx = e.offsetX - was.x, dy = e.offsetY - was.y
      active.set(e.pointerId, { x: e.offsetX, y: e.offsetY })
      if (active.size === 2) {
        const [a, b] = [...active.values()] as [{ x: number; y: number }, { x: number; y: number }]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch) this.user.zoom = clamp(this.user.zoom * (d / pinch), 0.6, 2.4)
        pinch = d
      } else if (mode === 'lid') this.dragLid(lidAt(e.offsetY) - grabbed)
      else {
        this.user.az -= dx * 0.0062
        this.user.el = clamp(this.user.el + dy * 0.0048, 0.05 - this.shot.el, 1.45 - this.shot.el)
      }
      this.touch(20)
    })
    const up = (e: PointerEvent) => {
      active.delete(e.pointerId); pinch = 0
      if (mode === 'lid') this.onDrag('end', this.fx.lid)
      if (!active.size) { mode = null; c.style.cursor = 'grab' }
    }
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up)
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.user.zoom = clamp(this.user.zoom * Math.exp(-e.deltaY * 0.0011), 0.6, 2.4); this.touch(20) }, { passive: false })
    c.addEventListener('dblclick', () => this.recentre())
  }

  dragLid(mm: number) {
    const t = this.truth; if (!t) return
    this.fx.lid = clamp(mm, t.min, t.max)
    const rig = this.rig
    if (rig && rig.pose.foldMajor > 0.5) rig.pose.h = this.fx.lid
    this.onDrag('move', this.fx.lid)
    this.touch()
  }

  toScreen(v: THREE.Vector3) {
    const p = v.clone().project(this.camera)
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h, z: p.z }
  }

  private tag(id: string, kind: LabelKind, text: string, pos: THREE.Vector3, show: number, dx = 0, dy = 0) {
    let t = this.tags.get(id)
    if (!t) {
      const el = document.createElement('div'); el.className = `tag tag-${kind}`
      this.overlay.appendChild(el); t = { el, pos: new THREE.Vector3(), show: 0, dx: 0, dy: 0 }; this.tags.set(id, t)
    }
    if (t.el.textContent !== text) t.el.textContent = text
    t.pos.copy(pos); t.show = show; t.dx = dx; t.dy = dy
  }

  private bar(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, show: number, thick = 0.016) {
    m.visible = show > 0.01; if (!m.visible) return
    const len = a.distanceTo(b)
    m.position.copy(a).lerp(b, 0.5); m.scale.set(thick, thick, Math.max(0.001, len * show)); m.lookAt(b)
    ;(m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, show * 1.5)
  }

  private loop(now: number) {
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016); this.last = now
    if (this.tl?.isActive()) { this.touch(12); this.onTime(this.tl.time(), this.tl.duration()) }
    if (this.dirty <= 0) return
    this.dirty--
    this.draw(dt)
  }

  /** Renders one frame. Also used to grab stills. */
  draw(dt = 1) {
    const { fx, rig } = this
    const s = this.seen, k = 1 - Math.exp(-dt * 11), t = this.shot
    const goal = { az: t.az + this.user.az, el: clamp(t.el + this.user.el, 0.04, 1.5), x: t.x, y: t.y, z: t.z, rw: t.rw, rh: t.rh, zoom: this.user.zoom }
    let moving = 0
    for (const key of Object.keys(goal) as (keyof typeof goal)[]) { const d = goal[key] - s[key]; s[key] += d * k; moving += Math.abs(d) }
    if (moving > 0.0008) this.touch(2)

    const { w, h } = this.size, i = this.insets
    const fw = Math.max(120, w - i.l - i.r), fh = Math.max(120, h - i.t - i.b)
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    // Pull back until the shot fits the part of the screen that no panel covers.
    const dist = Math.max((s.rh / half) * (h / fh), (s.rw / half) * (h / fw), 3) / s.zoom
    this.eye.set(Math.sin(s.az) * Math.cos(s.el), Math.sin(s.el), Math.cos(s.az) * Math.cos(s.el))
    this.camera.aspect = w / h
    this.camera.position.set(s.x, s.y, s.z).addScaledVector(this.eye, dist)
    this.camera.lookAt(s.x, s.y, s.z)
    this.camera.setViewOffset(w, h, w / 2 - (i.l + fw / 2), h / 2 - (i.t + fh / 2), w, h)
    this.camera.updateMatrixWorld()

    const flatEye = this.eye.clone().setY(0).normalize()
    for (const r of this.rigs) r.update(flatEye)
    for (const g of this.goods.values()) g.update()
    this.twin?.rig.update(flatEye)
    // While one carton replaces another, measurements belong to whichever is on the table.
    const lead = fx.swap < 0.5 && this.rigs.length > 1 ? this.rigs[0]! : rig
    if (lead) this.dress(lead, flatEye)
    else { for (const m of [this.contact, this.air, this.airTop, this.gap, this.gapFill, this.lidLine, this.ruler.group, this.ruler.grip, ...this.lines]) m.visible = false; this.onLive(null); for (const g of this.tags.values()) g.show = 0 }

    for (const g of this.tags.values()) {
      const on = g.show > 0.02
      g.el.style.opacity = String(on ? Math.min(1, g.show) : 0)
      if (!on) continue
      const p = this.toScreen(g.pos)
      g.el.style.transform = `translate3d(${(p.x + g.dx).toFixed(1)}px,${(p.y + g.dy).toFixed(1)}px,0) translate(-50%,-50%)`
    }
    this.renderer.render(this.scene, this.camera)
  }

  private dress(rig: CartonRig, eye: THREE.Vector3) {
    const { fx } = this, p = rig.pose, { l: L, w: W } = rig.spec.outer, wall = rig.spec.wall
    const o = new THREE.Vector3(p.x, p.y, p.z), hl = (L / 2) * U, hw = (W / 2) * U
    const lift = clamp(1 - p.y / 1.6, 0, 1) * p.open
    this.contact.visible = lift > 0.02
    this.contact.position.set(o.x, 0.004, o.z); this.contact.scale.set(L * U * 1.42, W * U * 1.42, 1)
    ;(this.contact.material as THREE.MeshBasicMaterial).opacity = 0.42 * lift

    const top = fx.lid * U, sx = eye.x >= 0 ? 1 : -1, sz = eye.z >= 0 ? 1 : -1
    // The ruler stands by the corner nearest the camera's right hand.
    const right = new THREE.Vector3(eye.z, 0, -eye.x)
    const corner = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => new THREE.Vector3(a! * hl, 0, b! * hw)).reduce((m, c) => (c.dot(right) > m.dot(right) ? c : m))
    const foot = o.clone().add(corner).addScaledVector(right, 0.62)
    this.ruler.group.position.copy(foot); this.ruler.group.rotation.y = Math.atan2(eye.x, eye.z)
    this.ruler.update(fx.lid, fx.ruler)
    const gripAt = foot.clone().addScaledVector(right, 0.36).setY(top)
    this.ruler.grip.position.copy(gripAt); this.ruler.grip.rotation.y = this.ruler.group.rotation.y; this.ruler.grip.scale.setScalar(Math.max(0.001, fx.ruler))
    this.bar(this.lidLine, o.clone().add(corner).setY(top), gripAt.clone().addScaledVector(eye, 0.03), fx.ruler)

    const t = this.truth
    if (t && fx.ruler > 0.01) this.onLive({ lid: fx.lid, outer: { ...t.outer, h: fx.lid }, bill: bill({ ...t.outer, h: fx.lid }, t.actual, t.courier) })
    else this.onLive(null)
    this.tag('lid', 'lid', `${(fx.lid / 10).toFixed(1)} cm`, gripAt.clone().addScaledVector(right, 0.05), fx.ruler, 0, -26)

    // Length and width, drawn on the mat where a tape measure would lie.
    const y = 0.012, gap = 0.2, d = fx.dims
    const a = o.clone().add(new THREE.Vector3(-hl, y, sz * (hw + gap))), b = o.clone().add(new THREE.Vector3(hl, y, sz * (hw + gap)))
    const c = o.clone().add(new THREE.Vector3(sx * (hl + gap), y, -hw)), e = o.clone().add(new THREE.Vector3(sx * (hl + gap), y, hw))
    this.bar(this.lines[0]!, a, b, d); this.bar(this.lines[1]!, c, e, d)
    const tick = (m: THREE.Mesh, q: THREE.Vector3, v: THREE.Vector3) => this.bar(m, q.clone().sub(v), q.clone().add(v), d)
    const vx = new THREE.Vector3(0.06, 0, 0), vz = new THREE.Vector3(0, 0, 0.06)
    tick(this.lines[2]!, a, vz); tick(this.lines[3]!, b, vz); tick(this.lines[4]!, c, vx); tick(this.lines[5]!, e, vx)
    this.tag('l', 'dim', `${L / 10} cm`, a.clone().lerp(b, 0.5), d, 0, 0)
    this.tag('w', 'dim', `${W / 10} cm`, c.clone().lerp(e, 0.5), d, 0, 0)

    const airH = t ? Math.max(0, top - 2 * wall * U - (t.airTop + 2 * wall) * U) : 0
    const showAir = fx.air > 0.01 && airH > 0.02
    this.air.visible = this.airTop.visible = showAir
    if (showAir) {
      const s = new THREE.Vector3((L - 2 * wall) * U * 0.996, airH, (W - 2 * wall) * U * 0.996)
      for (const m of [this.air, this.airTop]) { m.scale.copy(s); m.position.copy(o).setY((t!.airTop + 2 * wall) * U + airH / 2) }
      const u = (this.air.material as THREE.ShaderMaterial).uniforms; u.a!.value = fx.air; (u.s!.value as THREE.Vector3).copy(s)
      ;(this.airTop.material as THREE.LineBasicMaterial).opacity = fx.air * 0.8
      this.tag('air', 'air', this.airLabel((s.x * s.y * s.z)), this.air.position, fx.air)
    } else this.tag('air', 'air', '', o, 0)

    const inside = (m: THREE.Object3D, g: Block, grow = 0) => {
      m.scale.set(g.dx * U + grow, g.dz * U + grow, g.dy * U + grow)
      m.position.set(o.x - hl + (wall + g.x + g.dx / 2) * U, o.y + (2 * wall + g.z + g.dz / 2) * U, o.z - hw + (wall + g.y + g.dy / 2) * U)
    }
    this.gap.visible = this.gapFill.visible = fx.gap > 0.01 && !!this.gapBlock
    if (this.gapBlock && this.gap.visible) {
      inside(this.gap, this.gapBlock); inside(this.gapFill, this.gapBlock)
      ;(this.gap.material as THREE.LineBasicMaterial).opacity = fx.gap; (this.gapFill.material as THREE.MeshBasicMaterial).opacity = fx.gap * 0.32
    }
    while (this.hits.length < this.hitBlocks.length) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: CLASH, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }))
      m.renderOrder = 9; m.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: CLASH, transparent: true, depthTest: false, toneMapped: false })))
      this.hits.push(m); this.scene.add(m)
    }
    this.hits.forEach((m, n) => {
      const g = this.hitBlocks[n]; m.visible = !!g && fx.clash > 0.01
      if (!g) return
      inside(m, g, 0.01); (m.material as THREE.MeshBasicMaterial).opacity = fx.clash * 0.42; ((m.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity = fx.clash
      m.children[0]!.renderOrder = 10
    })
    const tw = this.twin
    const over = (r: CartonRig, h: number) => new THREE.Vector3(r.pose.x, r.pose.y + h * U + 0.62, r.pose.z)
    this.tag('was', 'was', tw?.text ?? '', tw ? over(tw.rig, tw.rig.spec.outer.h) : o, tw ? fx.twin : 0)
    this.tag('ours', 'ours', tw?.ours ?? '', over(rig, fx.lid), tw ? fx.twin : 0)
    const h0 = this.hits[0]
    this.tag('clash', 'clash', this.clashText, h0 && this.hitBlocks.length ? h0.position.clone().setY(h0.position.y + h0.scale.y / 2 + 0.35) : o, this.hitBlocks.length ? fx.clash : 0)
  }

  dispose() { cancelAnimationFrame(this.raf); this.tl?.kill(); this.renderer.dispose(); this.overlay.replaceChildren() }
}
export type { Band }
