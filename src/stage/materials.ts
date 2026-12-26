import * as THREE from 'three'

/** 1 scene unit = 100 mm. */
export const U = 1 / 100
export const INK = '#1c1a17'
export const ORANGE = '#ff4f12'
export const CLASH = '#c4002f'
const FONT = '"Anek Latin Variable", sans-serif'

let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d')!, w, h)
  return c
}

export function tex(c: HTMLCanvasElement, { srgb = true, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Kraft liner: one tile is 200 × 200 mm. */
export const KRAFT_TILE = 200
function kraftColour() {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = '#cfae83'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y = rnd() * h, r = 60 + rnd() * 190
      const gr = g.createRadialGradient(x, y, 0, x, y, r)
      const dark = rnd() < 0.5
      gr.addColorStop(0, dark ? 'rgba(128,92,54,.03)' : 'rgba(240,214,172,.04)'); gr.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    // The faint washboard of the flutes showing through the liner.
    const flutes = 30
    for (let i = 0; i < flutes; i++) {
      const x = (i / flutes) * w, fw = w / flutes
      const gr = g.createLinearGradient(x, 0, x + fw, 0)
      gr.addColorStop(0, 'rgba(96,66,34,.055)'); gr.addColorStop(0.5, 'rgba(255,236,200,.05)'); gr.addColorStop(1, 'rgba(96,66,34,.055)')
      g.fillStyle = gr; g.fillRect(x, 0, fw, h)
    }
    for (let i = 0; i < 15000; i++) {
      const x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI, l = 3 + rnd() * 15
      g.strokeStyle = rnd() < 0.55 ? `rgba(84,54,24,${0.05 + rnd() * 0.13})` : `rgba(255,234,196,${0.05 + rnd() * 0.14})`
      g.lineWidth = 0.5 + rnd() * 0.9
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rnd() * 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke()
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(62,38,16,${0.12 + rnd() * 0.25})`
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 1.6)
    }
  })
}
function kraftBump() {
  return canvas(512, 512, (g, w, h) => {
    for (let x = 0; x < w; x++) {
      const v = 128 + 46 * Math.cos((x / w) * 30 * Math.PI * 2)
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, h)
    }
    for (let i = 0; i < 9000; i++) {
      const v = rnd() < 0.5 ? 0 : 255
      g.fillStyle = `rgba(${v},${v},${v},.10)`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1)
    }
  })
}
/** The wavy cross-section you see on a cut edge. One tile is 7 mm of board. */
function corrugation() {
  return canvas(256, 128, (g, w, h) => {
    g.fillStyle = '#6d4a29'; g.fillRect(0, 0, w, h)
    g.lineCap = 'round'
    g.strokeStyle = '#d8b382'; g.lineWidth = 15
    g.beginPath()
    for (let x = -8; x <= w + 8; x += 4) { const y = h / 2 + Math.cos((x / w) * Math.PI * 2) * (h / 2 - 24); if (x < 0) g.moveTo(x, y); else g.lineTo(x, y) }
    g.stroke()
    g.fillStyle = '#d2ab79'; g.fillRect(0, 0, w, 17); g.fillRect(0, h - 17, w, 17)
  })
}

export interface Shared {
  kraft: THREE.Texture; bump: THREE.Texture; flute: THREE.Texture; bubbles: THREE.Texture
}
let shared: Shared | null = null
export function textures(): Shared {
  shared ??= {
    kraft: tex(kraftColour(), { repeat: true }),
    bump: tex(kraftBump(), { srgb: false, repeat: true }),
    flute: tex(corrugation(), { repeat: true }),
    bubbles: tex(bubbleNormal(), { srgb: false, repeat: true }),
  }
  for (const t of Object.values(shared)) t.userData.shared = true
  return shared
}

export function board() {
  const t = textures()
  const face = new THREE.MeshStandardMaterial({ map: t.kraft, bumpMap: t.bump, bumpScale: 0.35, roughness: 0.95, metalness: 0, transparent: true })
  const cut = new THREE.MeshStandardMaterial({ map: t.flute, roughness: 1, transparent: true })
  const side = new THREE.MeshStandardMaterial({ color: '#c09a6c', roughness: 1, transparent: true })
  return { face, cut, side }
}

/** Hexagonal bubble wrap as a normal map. */
function bubbleNormal() {
  const n = 256
  return canvas(n, n, (g) => {
    const img = g.createImageData(n, n)
    const cells: [number, number][] = [[0.25, 0.25], [0.75, 0.25], [0, 0.75], [0.5, 0.75], [1, 0.75]]
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let nx = 0, ny = 0, nz = 1
      for (const [cx, cy] of cells) {
        const dx = (x / n - cx) / 0.215, dy = (y / n - cy) / 0.215, d = dx * dx + dy * dy
        if (d < 1) { const k = Math.min(1, Math.pow(d, 1.1)); nx = dx * k; ny = -dy * k; nz = Math.sqrt(Math.max(0.05, 1 - k * 0.8)) }
      }
      const i = (y * n + x) * 4, l = Math.hypot(nx, ny, nz)
      img.data[i] = 128 + (nx / l) * 127; img.data[i + 1] = 128 + (ny / l) * 127; img.data[i + 2] = 128 + (nz / l) * 127; img.data[i + 3] = 255
    }
    g.putImageData(img, 0, 0)
  })
}

const font = (px: number, weight = 700) => `${weight} ${px}px ${FONT}`

/** What the box maker prints on the outside, in one flexo ink. Sized in real millimetres. */
export function boxPrint(w: number, strip: number, size: string, wide: boolean) {
  const k = 4
  const c = canvas(Math.round(w * k), Math.round(strip * k), (g) => {
    g.scale(k, k)
    g.fillStyle = INK; g.strokeStyle = INK
    const y = (v: number) => strip - v // measured up from the table
    if (wide) {
      g.font = font(38, 800); g.textBaseline = 'alphabetic'
      g.fillText('dabba', 16, y(20))
      g.font = font(8, 600)
      g.fillText(size, 17, y(9.5))
    }
    const ix = wide ? w - 78 : w / 2 - 27
    up(g, ix, y(16)); up(g, ix + 19, y(16))
    glass(g, ix + 44, y(16))
    // Ink never lands evenly on corrugated board.
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < w * 26; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.5})`; g.fillRect(rnd() * w, rnd() * strip, 0.3 + rnd() * 0.8, 0.3 + rnd() * 0.5) }
  })
  return tex(c)
}
function up(g: CanvasRenderingContext2D, x: number, y: number) {
  g.beginPath(); g.moveTo(x + 7, y - 29); g.lineTo(x + 14, y - 19); g.lineTo(x + 9.6, y - 19); g.lineTo(x + 9.6, y - 4); g.lineTo(x + 4.4, y - 4); g.lineTo(x + 4.4, y - 19); g.lineTo(x, y - 19); g.closePath(); g.fill()
  g.fillRect(x, y - 1.8, 14, 1.8)
}
function glass(g: CanvasRenderingContext2D, x: number, y: number) {
  g.beginPath(); g.moveTo(x, y - 29); g.lineTo(x + 16, y - 29); g.quadraticCurveTo(x + 16, y - 14, x + 9.3, y - 13); g.lineTo(x + 9.3, y - 3); g.lineTo(x + 14, y); g.lineTo(x + 2, y); g.lineTo(x + 6.7, y - 3); g.lineTo(x + 6.7, y - 13); g.quadraticCurveTo(x, y - 14, x, y - 29); g.fill()
  g.save(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 1.3; g.strokeStyle = '#000'
  g.beginPath(); g.moveTo(x + 8, y - 30); g.lineTo(x + 5.6, y - 25); g.lineTo(x + 9.4, y - 22.5); g.lineTo(x + 7.4, y - 18.5); g.stroke(); g.restore()
}
export { font }
