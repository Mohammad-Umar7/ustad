import gsap from 'gsap'
import * as THREE from 'three'
import type { Block } from '../engine/analyse'
import { bill } from '../engine/courier'
import type { Bill, Carton, Courier, Dims } from '../engine/types'
import { CartonRig } from './carton'
import type { Shot } from './frame'
import type { Good } from './goods'
import { CLASH, ORANGE, U } from './materials'
import { type Band, makeContact, makeMat, PriceRuler, studio } from './table'

export interface Fx { ruler: number; dims: number; air: number; clash: number; gap: number; lid: number; swap: number; twin: number }
export interface LivePrice { lid: number; outer: Dims; bill: Bill }

type LabelKind = 'dim' | 'lid' | 'air' | 'clash' | 'gap' | 'was' | 'ours'
interface Tag { el: HTMLDivElement; pos: THREE.Vector3; show: number; dx: number; dy: number }

const clamp = THREE.MathUtils.clamp
