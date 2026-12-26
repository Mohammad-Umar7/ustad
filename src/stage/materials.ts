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
