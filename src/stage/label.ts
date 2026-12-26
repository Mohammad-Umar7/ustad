import * as THREE from 'three'
import { canvas, font, INK, tex } from './materials'

/** Bars from the text itself, so two different parcels never carry the same label. */
export function bars(text: string, n = 46): number[] {
  let h = 2166136261
  const out: number[] = []
  for (let i = 0; out.length < n; i++) { h = Math.imul(h ^ text.charCodeAt(i % text.length) ^ i, 16777619) >>> 0; out.push(1 + (h % 3)) }
  return out
}

/** The label that lands on the closed box. */
export function printLabel(f: { size: string; billed: string; mode: string }): THREE.Texture {
  const c = canvas(700, 490, (g, w, h) => {
    g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, h)
    g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 5
    g.strokeRect(14, 14, w - 28, h - 28)
    g.beginPath(); g.moveTo(14, 130); g.lineTo(w - 14, 130); g.moveTo(14, 318); g.lineTo(w - 14, 318); g.moveTo(430, 14); g.lineTo(430, 130); g.moveTo(350, 130); g.lineTo(350, 318); g.stroke()
    g.textBaseline = 'middle'; g.textAlign = 'left'
    g.font = font(84, 800); g.fillText('dabba', 36, 76)
    g.textAlign = 'center'; g.font = font(50, 700); g.fillText(f.mode, 565, 76)
    g.textAlign = 'left'; g.font = font(26, 500); g.fillText('Billed weight', 36, 164); g.fillText('Size, cm', 374, 164)
    g.font = font(92, 800); g.fillText(f.billed, 34, 246)
    g.font = font(60, 700); g.fillText(f.size, 372, 246, 290)
    let x = 40; const b = bars(f.size + f.billed + f.mode, 60), k = (w - 80) / b.reduce((s, v) => s + v, 0)
    b.forEach((v, i) => { if (i % 2 === 0) g.fillRect(x, 344, v * k, 108); x += v * k })
  })
  return tex(c)
}
