import * as THREE from 'three'
import { expect, test } from 'vitest'
import type { Turn } from '../engine/types'
import { turnToQuat } from './turn'

/** The solver says which side goes where. The 3D has to turn the thing the same way. */
test('every turn puts each side of the item along the axis the solver chose', () => {
  const size = [98, 58, 9] // length, width, height
  const turns: Turn[] = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1], [1, 2, 0], [2, 1, 0]]
  for (const turn of turns) {
    // three.js: x is length, y is height, z is width
    const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(size[0], size[2], size[1]))
    const m = new THREE.Matrix4().makeRotationFromQuaternion(turnToQuat(turn)), got = box.applyMatrix4(m).getSize(new THREE.Vector3())
    expect([got.x, got.z, got.y].map(Math.round), `turn ${turn.join('')}`).toEqual(turn.map((a) => size[a]))
  }
})
