import * as THREE from 'three'
import { canvas, font, INK, tex } from './materials'

/** Bars from the text itself, so two different parcels never carry the same label. */
export function bars(text: string, n = 46): number[] {
  let h = 2166136261
  const out: number[] = []
  for (let i = 0; out.length < n; i++) { h = Math.imul(h ^ text.charCodeAt(i % text.length) ^ i, 16777619) >>> 0; out.push(1 + (h % 3)) }
  return out
}
