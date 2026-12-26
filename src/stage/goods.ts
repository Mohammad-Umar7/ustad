import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Product } from '../engine/types'
import { canvas, font, tex, textures, U } from './materials'
import { QUATS } from './turn'

/** Local axes: length → x, height → y, width → z. */
export interface GoodPose {
  /** Which of the six turns it takes when `r` is 1. */
  turn: number
  x: number; y: number; z: number; r: number; wrap: number; hot: number; ghost: number; scale: number; spin: number }
export const restPose = (): GoodPose => ({ turn: 0, x: 0, y: 0, z: 0, r: 0, wrap: 0, hot: 0, ghost: 0, scale: 0, spin: 0 })

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...p })
const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[]) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o }

function paper(base: string, draw?: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 512, h = 512) {
  return tex(canvas(w, h, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h)
    for (let i = 0; i < w * h * 0.02; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5) }
    draw?.(g, w, h)
  }))
}

function giftBox(p: Product) {
  const g = new THREE.Group()
  const { l, w, h } = p.size
  const lidH = h * 0.42
  const k = 4
  // A block-printed lid: rows of small flames, the way a hand-carved stamp repeats, never quite even.
  const top = paper('#20386b', (c, W, H) => {
    const flame = (x: number, y: number, s: number) => {
      c.beginPath(); c.moveTo(x, y - s); c.bezierCurveTo(x + s * 0.75, y - s * 0.1, x + s * 0.55, y + s * 0.62, x, y + s * 0.62); c.bezierCurveTo(x - s * 0.55, y + s * 0.62, x - s * 0.75, y - s * 0.1, x, y - s); c.fill()
    }
    const step = 66
    for (let r = 0; r * step < H + step; r++) for (let q = 0; q * step < W + step; q++) {
      const x = q * step + (r % 2 ? step / 2 : 0) + Math.random() * 2, y = r * step + 24 + Math.random() * 2
      c.fillStyle = `rgba(240,196,92,${0.78 + Math.random() * 0.2})`; flame(x, y, 19)
      c.fillStyle = '#20386b'; flame(x, y + 5, 8)
    }
    const lw = W * 0.56, lh = H * 0.4, x = (W - lw) / 2, y = (H - lh) / 2
    c.fillStyle = '#f3ead6'; c.fillRect(x, y, lw, lh)
    c.strokeStyle = '#20386b'; c.lineWidth = 3; c.strokeRect(x + 10, y + 10, lw - 20, lh - 20)
    c.fillStyle = '#20386b'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = font(76, 700); c.fillText('roshni', W / 2, y + lh * 0.45)
    c.font = font(24, 500); c.fillText('two hand-poured candles', W / 2, y + lh * 0.75)
  }, l * k, w * k)
  const navy = std({ color: '#20386b', roughness: 0.82 }), cream = std({ color: '#e9dfc8', roughness: 0.88 })
  const base = mesh(new RoundedBoxGeometry((l - 2.4) * U, (h - 2) * U, (w - 2.4) * U, 3, 1.1 * U), cream)
  base.position.y = -1 * U
  const lid = mesh(new RoundedBoxGeometry(l * U, lidH * U, w * U, 3, 1.2 * U), navy)
  lid.position.y = (h / 2 - lidH / 2) * U
  const face = mesh(new THREE.PlaneGeometry((l - 1.6) * U, (w - 1.6) * U), std({ map: top, roughness: 0.78 }))
  face.rotation.x = -Math.PI / 2; face.position.y = (h / 2) * U + 0.0006; face.castShadow = false
  g.add(base, lid, face)
  return g
}

function sachet(p: Product) {
  const g = new THREE.Group(); const { l, w, h } = p.size
  const art = paper('#e8c9a0', (c, W, H) => {
    c.fillStyle = '#b3352b'; c.fillRect(0, 0, W, H * 0.3)
    c.fillStyle = '#f7ecd9'; c.font = font(74, 700); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('wax melt', 34, H * 0.155)
    c.fillStyle = '#4a2a1a'; c.font = font(40, 600); c.fillText('mogra', 34, H * 0.47); c.font = font(27, 500); c.fillText('free sample, 40 g', 34, H * 0.62)
    c.strokeStyle = 'rgba(74,42,26,.35)'; c.lineWidth = 2
    for (let x = 0; x < W; x += 9) { c.beginPath(); c.moveTo(x, H * 0.93); c.lineTo(x, H); c.stroke(); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H * 0.045); c.stroke() }
  }, 784, 464)
  const geo = new THREE.BoxGeometry(l * U, h * U, w * U, 24, 1, 16)
  const pos = geo.attributes.position!
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (l * U), z = pos.getZ(i) / (w * U)
    const puff = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) * 2, 4)), 0.8) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) * 2, 4)), 0.8)
    pos.setY(i, pos.getY(i) * (0.14 + 0.86 * puff))
  }
  geo.computeVertexNormals()
  const m = std({ map: art, roughness: 0.62 }), s = std({ color: '#d8b88c' })
  g.add(mesh(geo, [s, s, m, m, s, s]))
  return g
}

function soap(p: Product) {
  const g = new THREE.Group(); const { l, w, h } = p.size
  const bar = mesh(new RoundedBoxGeometry((l - 1) * U, (h - 1) * U, (w - 1) * U, 4, 4 * U), std({ color: '#c9d3a6', roughness: 0.5 }))
  const band = paper('#f4efe2', (c, W, H) => {
    c.fillStyle = '#3d5a34'; c.font = font(120, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('neem', W / 2, H / 2 - 14)
    c.font = font(34, 600); c.fillText('cold pressed', W / 2, H / 2 + 74); c.fillRect(0, 0, W, 16); c.fillRect(0, H - 16, W, 16)
  }, 480, 480)
  const plain = std({ color: '#efe9da' }), m = std({ map: band })
  g.add(bar, mesh(new THREE.BoxGeometry(l * 0.52 * U, h * U, w * U), [plain, plain, m, plain, plain, plain]))
  return g
}

function jar(p: Product) {
  const g = new THREE.Group(); const { l, h } = p.size; const r = (l / 2) * U, H = h * U, lid = H * 0.16
  const glass = new THREE.MeshPhysicalMaterial({ color: '#b86a2c', transparent: true, opacity: 0.62, roughness: 0.08, clearcoat: 1, side: THREE.DoubleSide })
  const pts = [[0, 0], [0.86, 0], [0.96, 0.04], [0.97, 0.12], [0.97, 0.74], [0.92, 0.82], [0.86, 0.84]].map(([a, b]) => new THREE.Vector2(a! * r, b! * H - H / 2))
  g.add(mesh(new THREE.LatheGeometry(pts, 56), glass))
  const wax = mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.84, H * 0.6, 48), std({ color: '#f5e7c8', roughness: 0.45 })); wax.position.y = -H * 0.17; g.add(wax)
  const metal = std({ color: '#2b2723', roughness: 0.35, metalness: 0.7 })
  const cap = mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.94, lid, 56), metal); cap.position.y = H / 2 - lid / 2; g.add(cap)
  const art = paper('#f6efe0', (c, W, Hh) => {
    c.fillStyle = '#2b2723'; c.textAlign = 'center'; c.textBaseline = 'middle'
    for (const x of [W * 0.25, W * 0.75]) { c.font = font(96, 700); c.fillText('chandan', x, Hh * 0.42); c.font = font(34, 500); c.fillText('sandalwood candle', x, Hh * 0.7) }
    c.fillStyle = '#c9812b'; c.fillRect(0, Hh - 14, W, 14); c.fillRect(0, 0, W, 14)
  }, 1024, 256)
  const label = mesh(new THREE.CylinderGeometry(r * 0.985, r * 0.985, H * 0.42, 56, 1, true), std({ map: art, roughness: 0.75 })); label.position.y = -H * 0.09; g.add(label)
  return g
}

function mug(p: Product) {
  const g = new THREE.Group(); const { l, w, h } = p.size; const r = (w / 2) * U, H = h * U
  const clay = std({ color: '#b5532e', roughness: 0.86 }), glaze = new THREE.MeshPhysicalMaterial({ color: '#efe6d4', roughness: 0.28, clearcoat: 0.6, side: THREE.DoubleSide })
  const cx = -(l / 2) * U + r
  const pt = (a: [number, number][]) => a.map(([x, y]) => new THREE.Vector2(x * r, y * H - H / 2))
  const foot = mesh(new THREE.LatheGeometry(pt([[0, 0], [0.7, 0], [0.8, 0.02], [0.95, 0.12], [0.99, 0.34]]), 64), clay)
  const body = mesh(new THREE.LatheGeometry(pt([[0.99, 0.34], [1, 0.5], [0.98, 0.97], [0.96, 1], [0.92, 0.985], [0.9, 0.5], [0.82, 0.14], [0, 0.1]]), 64), glaze)
  const hr = ((l - w) * U) * 0.92
  const handle = mesh(new THREE.TorusGeometry(hr * 0.98, 0.062, 14, 40, Math.PI), glaze); handle.rotation.z = -Math.PI / 2; handle.position.x = r * 0.93; handle.scale.set(1.05, 0.96, 1)
  const in_ = new THREE.Group(); in_.add(foot, body, handle); in_.position.x = cx; g.add(in_)
  return g
}

function book(p: Product) {
  const g = new THREE.Group(); const { l, w, h } = p.size
  const art = paper('#8f2438', (c, W, H) => {
    c.save(); c.translate(W / 2, H / 2)
    c.strokeStyle = '#eebf6d'; c.lineWidth = 5
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(0, 0, 34 + i * 24, 0, Math.PI * 2); c.setLineDash(i % 2 ? [16, 13] : []); c.stroke() }
    c.restore(); c.setLineDash([]); c.fillStyle = '#eebf6d'; c.font = font(60, 700); c.fillText('2027', 44, H - 46)
  }, 840, 592)
  const cloth = std({ color: '#8f2438', roughness: 0.9 }), cover = std({ map: art, roughness: 0.85 }), pages = std({ color: '#efe8d8', roughness: 1 })
  const t = 2.2
  for (const s of [1, -1]) { const c = mesh(new RoundedBoxGeometry(l * U, t * U, w * U, 2, 0.8 * U), cloth); c.position.y = s * (h / 2 - t / 2) * U; g.add(c) }
  const f = mesh(new THREE.PlaneGeometry((l - 1.5) * U, (w - 1.5) * U), cover); f.rotation.x = -Math.PI / 2; f.position.y = (h / 2) * U + 0.0006; f.castShadow = false
  const block = mesh(new THREE.BoxGeometry((l - 6) * U, (h - 2 * t) * U, (w - 6) * U), pages); block.position.x = 1 * U
  const spine = mesh(new RoundedBoxGeometry(t * U, h * U, w * U, 2, 0.8 * U), cloth); spine.position.x = -(l / 2 - t / 2) * U
  g.add(f, block, spine)
  return g
}

function plain(p: Product) {
  const g = new THREE.Group(); const { l, w, h } = p.size
  const art = paper('#f1ede4', (c, W, H) => {
    c.fillStyle = '#1c1a17'; c.textAlign = 'center'; c.textBaseline = 'middle'
    let px = 92; do { c.font = font(px, 700); px -= 4 } while (c.measureText(p.name).width > W * 0.84 && px > 26)
    c.fillText(p.name, W / 2, H * 0.44); c.font = font(38, 500); c.fillText(`${l / 10} × ${w / 10} × ${h / 10} cm`, W / 2, H * 0.62)
  }, 768, Math.max(160, Math.round((768 * w) / l)))
  const side = std({ color: '#e4dfd3' })
  const b = mesh(new RoundedBoxGeometry(l * U, h * U, w * U, 3, 1.5 * U), side)
  const f = mesh(new THREE.PlaneGeometry((l - 3) * U, (w - 3) * U), std({ map: art })); f.rotation.x = -Math.PI / 2; f.position.y = (h / 2) * U + 0.0008; f.castShadow = false
  g.add(b, f)
  return g
}

const picture = (url: string) => { const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }

/** Something the seller photographed, wearing its own surfaces. */
function photo(p: Product) {
  const g = new THREE.Group(), { l, w, h } = p.size, s = p.skin ?? { tint: '#d8cfbe' }
  // A photo already has light and shade in it, so it only takes a little more from the table lamp.
  const face = (url?: string) => std(url ? { map: picture(url), roughness: 0.9 } : { color: s.tint, roughness: 0.9 })
  const top = face(s.top), front = face(s.front), side = face(s.side)
  // three.js order: +x, -x, top, bottom, near, far
  g.add(mesh(new THREE.BoxGeometry(l * U, h * U, w * U), [side, side, top, std({ color: s.tint, roughness: 0.9 }), front, front]))
  return g
}

/** A jar, bottle, tin or bowl from a photo: the right size and the right colour. */
function round(p: Product) {
  const g = new THREE.Group(), { l, w, h } = p.size, r = Math.min(l, w) / 2, k = Math.min(4, h * 0.08, r * 0.2)
  const line = [[0, -h / 2], [r - k, -h / 2], [r, -h / 2 + k], [r, h / 2 - k], [r - k, h / 2], [0, h / 2]].map(([x, y]) => new THREE.Vector2(x! * U, y! * U))
  const m = mesh(new THREE.LatheGeometry(line, 48), std({ color: p.skin?.tint ?? '#d8cfbe', roughness: 0.55 })); m.scale.set(l / Math.min(l, w), 1, w / Math.min(l, w))
  g.add(m)
  return g
}

const BUILD: Record<Product['look'], (p: Product) => THREE.Group> = { candle: giftBox, sachet, soap, jar, mug, book, plain, photo, round }

const Q0 = new THREE.Quaternion()

export class Good {
  readonly group = new THREE.Group()
  readonly pose = restPose()
  private wrap: THREE.Mesh | null = null
  private wrapMat: THREE.MeshPhysicalMaterial | null = null
  private skins: THREE.MeshStandardMaterial[] = []
  private hot = new THREE.Color('#ff1744')
  constructor(readonly uid: string, readonly spec: Product) {
    const body = BUILD[spec.look](spec)
    this.group.add(body)
    body.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!this.skins.includes(m)) this.skins.push(m) })
    // Always in the blended pass: switching a material between passes mid-animation recompiles it.
    for (const m of this.skins) { m.userData.opacity = m.opacity; m.transparent = true }
    if (spec.pad >= 4) {
      const n = textures().bubbles.clone(); n.needsUpdate = true
      n.repeat.set((spec.size.l + spec.pad * 2) / 22, (spec.size.w + spec.pad * 2) / 22)
      this.wrapMat = new THREE.MeshPhysicalMaterial({ color: '#f4f8fa', transparent: true, opacity: 0, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.18, normalMap: n, normalScale: new THREE.Vector2(0.55, 0.55), clearcoatNormalMap: n, clearcoatNormalScale: new THREE.Vector2(0.5, 0.5), depthWrite: false })
      const s = spec.size, d = spec.pad * 2 - 0.6
      this.wrap = new THREE.Mesh(new RoundedBoxGeometry((s.l + d) * U, (s.h + d) * U, (s.w + d) * U, 4, spec.pad * 0.9 * U), this.wrapMat)
      this.wrap.renderOrder = 3
      this.group.add(this.wrap)
    }
  }
  update() {
    const p = this.pose
    this.group.visible = p.scale > 0.002
    this.group.position.set(p.x, p.y, p.z)
    this.group.quaternion.slerpQuaternions(Q0, QUATS[p.turn]!, p.r)
    if (p.spin) this.group.rotateY(p.spin)
    this.group.scale.setScalar(p.scale)
    for (const m of this.skins) {
      m.emissive.copy(this.hot); m.emissiveIntensity = p.hot * 0.55
      const base = m.userData.opacity as number
      m.opacity = base * (1 - p.ghost * 0.55)
    }
    if (this.wrap && this.wrapMat) {
      this.wrap.visible = p.wrap > 0.01
      this.wrapMat.opacity = 0.2 * p.wrap
      const s = 1 + (1 - p.wrap) * 0.35
      this.wrap.scale.setScalar(s)
    }
  }
  dispose() {
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) { (m as THREE.MeshStandardMaterial).map?.dispose(); (m as THREE.Material).dispose() } } })
  }
}
