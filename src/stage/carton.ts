import * as THREE from 'three'
import type { Carton } from '../engine/types'
import { board, boxPrint, INK, KRAFT_TILE, ORANGE, U } from './materials'

/** Everything about the carton that can move. The rig is a pure function of this. */
export interface CartonPose {
  x: number; y: number; z: number
  tilt: number; yaw: number
  /** 0 = flattened the way cartons are delivered, 1 = square. */
  open: number
  botMinor: number; botMajor: number
  /** −1 folded back outside, 0 straight up, 1 shut. */
  flapMinor: number; flapMajor: number
  /** Outside height where the walls stop and the lid begins, mm. */
  h: number
  /** 0 up, 1 folded in. Only used once the carton has been cut. */
  foldMinor: number; foldMajor: number
  slit: number; trim: number
  tape: number; label: number
  xray: number
  /** Off the table entirely until it is needed. */
  show: number
}

export const flatPose = (c: Carton): CartonPose => ({
  x: 0, y: 0, z: 0, tilt: 0, yaw: 0, open: 0, botMinor: 0, botMajor: 0, flapMinor: 0, flapMajor: 0, h: c.outer.h,
  foldMinor: 0, foldMajor: 0, slit: 0, trim: 0, tape: 0, label: 0, xray: 0, show: 1,
})

const HALF = Math.PI / 2
