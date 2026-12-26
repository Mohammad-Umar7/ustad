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
