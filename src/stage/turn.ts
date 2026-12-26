import * as THREE from 'three'
import type { Turn } from '../engine/types'

/** Rotation that puts product axis `turn[i]` along carton axis i. */
export function turnToQuat(turn: Turn) {
  const axis = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)] // l, w, h
  const to = axis.map((a) => a.clone())
  const img: THREE.Vector3[] = []
  turn.forEach((productAxis, cartonAxis) => { img[productAxis] = to[cartonAxis]! })
  // Columns are the images of x (l), y (h), z (w).
  const m = new THREE.Matrix4().makeBasis(img[0]!, img[2]!, img[1]!)
  if (m.determinant() < 0) { img[0] = img[0]!.clone().negate(); m.makeBasis(img[0], img[2]!, img[1]!) }
  return new THREE.Quaternion().setFromRotationMatrix(m)
}

const TURNS: Turn[] = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1], [1, 2, 0], [2, 1, 0]]
export const QUATS = TURNS.map(turnToQuat)
/** A turn as a plain number, so the timeline can set it and also take it back. */
export const turnNo = (t: Turn) => TURNS.findIndex((x) => x.every((v, i) => v === t[i]))
