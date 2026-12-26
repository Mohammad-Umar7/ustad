import * as THREE from 'three'
import { canvas, font, INK, tex } from './materials'

/** A packing mat printed with a real centimetre grid. 1 unit = 10 cm. */
export function makeMat() {
  const g = new THREE.Group()
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ink: { value: new THREE.Color('#5d564a') }, fade: { value: 6.6 } },
    vertexShader: `varying vec3 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      varying vec3 vP; uniform vec3 ink; uniform float fade;
      float grid(vec2 p, float w){ vec2 d=fwidth(p); vec2 a=abs(fract(p-.5)-.5)/d; float l=min(a.x,a.y); return (1.-min(l/w,1.)); }
      void main(){
        float r=length(vP.xz*vec2(.86,1.05));
        float f=1.-smoothstep(fade*.42,fade,r);
        float fine=grid(vP.xz*10.,1.)*.085*(1.-smoothstep(2.4,4.8,r));
        float ten=grid(vP.xz,1.)*.2;
        gl_FragColor=vec4(ink,max(fine,ten)*f);
        #include <colorspace_fragment>
      }`,
  })
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), mat)
  grid.rotation.x = -Math.PI / 2; grid.position.y = 0.002; grid.renderOrder = 0
  g.add(grid)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.3, color: '#3a2a18' }))
  shadow.rotation.x = -Math.PI / 2; shadow.receiveShadow = true
  g.add(shadow)
  return g
}

/** A soft pool of darkness where something touches the table. */
export function makeContact() {
  const t = tex(canvas(256, 256, (g) => {
    const d = g.createImageData(256, 256)
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const dx = Math.max(0, Math.abs(x - 127.5) - 84) / 43, dy = Math.max(0, Math.abs(y - 127.5) - 84) / 43
      const a = Math.pow(Math.max(0, 1 - Math.hypot(dx, dy)), 2.1)
      d.data[(y * 256 + x) * 4 + 3] = a * 255
    }
    g.putImageData(d, 0, 0)
  }))
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, color: '#2a1d10', transparent: true, opacity: 0.4, depthWrite: false }))
  m.rotation.x = -Math.PI / 2; m.position.y = 0.004; m.renderOrder = 1
  return m
}

/** Two softboxes, a window and a pale room: what a product photographer would set up. */
export function studio(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene()
  const room = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; void main(){ float h=p.y*.5+.5; gl_FragColor=vec4(mix(vec3(.50,.45,.39),vec3(.93,.93,.95),smoothstep(.25,.9,h))*.72,1.); }',
  }))
  s.add(room)
  const box = (w: number, h: number, x: number, y: number, z: number, i: number, c = '#fff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m)
  }
  box(9, 6, -7, 9, 5, 7, '#fff3e2'); box(5, 9, 11, 5, 2, 2.6, '#e4eeff'); box(12, 2, 0, 6, -12, 3)
  const p = new THREE.PMREMGenerator(renderer)
  const t = p.fromScene(s, 0.03).texture
  p.dispose()
  return t
}

export interface Band { from: number; to: number; cost: number; billed: number }

/** The ruler that measures height in rupees. */
export class PriceRuler {
  readonly group = new THREE.Group()
  readonly grip = new THREE.Group()
  readonly W = 0.5
  private face: THREE.Mesh; private lit: THREE.Mesh; private back: THREE.Mesh
  private faceMat = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true })
  private litMat = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true })
  bands: Band[] = []
  top = 1
  private key = ''
  constructor() {
    this.back = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.03), new THREE.MeshStandardMaterial({ color: '#d9d4c8', roughness: 0.6, transparent: true }))
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.faceMat); this.lit = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.litMat)
    this.face.position.z = 0.017; this.lit.position.z = 0.021
    this.group.add(this.back, this.face, this.lit)
    const knob = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 6, 16), new THREE.MeshStandardMaterial({ color: '#ff4f12', roughness: 0.42 }))
    knob.rotation.z = Math.PI / 2
    this.grip.add(knob)
    for (const x of [-0.06, 0, 0.06]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.02), new THREE.MeshBasicMaterial({ color: '#8f2400' })); r.position.set(x, 0, 0.08); this.grip.add(r) }
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 0.5), new THREE.MeshBasicMaterial({ visible: false })); hit.name = 'grip'; this.grip.add(hit)
  }
  setBands(bands: Band[], topMm: number) {
    const key = JSON.stringify([bands, topMm]); if (key === this.key) return
    this.key = key; this.bands = bands; this.top = topMm
    const k = 5, w = 50
    const paint = (on: boolean) => tex(canvas(w * k, Math.round(topMm * k), (g) => {
      g.scale(k, k)
      const y = (v: number) => topMm - v
      g.fillStyle = on ? '#ff4f12' : '#f8f6f0'; g.fillRect(0, 0, w, topMm)
      bands.forEach((b, i) => {
        if (!on && i % 2) { g.fillStyle = '#ece8de'; g.fillRect(0, y(b.to), w, b.to - b.from) }
        g.fillStyle = on ? '#fff' : INK
        if (i) g.fillRect(0, y(b.from) - 0.35, w, 0.7)
        const size = Math.min(15, (b.to - b.from) * 0.62)
        if (size > 5) { g.font = font(size, 750); g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(`₹${b.cost}`, w - 4, y((b.from + b.to) / 2) + size * 0.06) }
      })
      g.fillStyle = on ? 'rgba(255,255,255,.85)' : 'rgba(28,26,23,.75)'
      for (let m = 0; m <= topMm; m += topMm > 260 ? 5 : 2) g.fillRect(0, y(m) - 0.15, m % 50 === 0 ? 9 : m % 10 === 0 ? 6 : 3, 0.3)
    }))
    this.faceMat.map?.dispose(); this.litMat.map?.dispose()
    this.faceMat.map = paint(false); this.litMat.map = paint(true); this.faceMat.needsUpdate = this.litMat.needsUpdate = true
    const H = topMm / 100
    this.back.scale.set(this.W, H, 1); this.back.position.y = H / 2
    this.face.scale.set(this.W, H, 1); this.face.position.y = H / 2
  }
  at(mm: number) { return this.bands.find((b) => mm <= b.to + 1e-6) ?? this.bands.at(-1) }
  update(lidMm: number, show: number) {
    this.group.visible = this.grip.visible = show > 0.01
    if (!this.group.visible) return
    const b = this.at(lidMm)
    for (const m of [this.faceMat, this.litMat, this.back.material as THREE.MeshStandardMaterial]) m.opacity = show
    this.group.scale.y = Math.max(0.001, show)
    this.lit.visible = !!b
    if (b) {
      const h = (b.to - b.from) / 100
      this.lit.scale.set(this.W, h, 1); this.lit.position.y = (b.from + b.to) / 200
      const uv = (this.lit.geometry as THREE.PlaneGeometry).attributes.uv!
      uv.setXY(0, 0, b.to / this.top); uv.setXY(1, 1, b.to / this.top); uv.setXY(2, 0, b.from / this.top); uv.setXY(3, 1, b.from / this.top); uv.needsUpdate = true
    }
  }
}
