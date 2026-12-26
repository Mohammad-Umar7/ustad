import { type PointerEvent as RPointer, useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import type { Product } from '../engine/types'
import { type Found, type Marks, measure, nudge, type Pt } from '../measure/measure'
import type { Reading } from '../measure/read'
import { toPhoto } from '../measure/read'
import { sizeUp } from '../measure/size-up'
import { skin } from '../measure/skin'
import { gramsIn, type Move } from '../shared/moves'
import type { Seen } from '../shared/wire'
import { doMoves } from '../state/show'
import { apply } from '../state/shop'
import { catchWords, doAloud, say, useTalk } from '../voice/line'
import { Camera, Cross } from './icons'
import { WEIGH } from './phrases'

/** Show Dabba a photo: it finds the corners, geometry finds the size, and every corner can be corrected by hand. */

type Kind = 'item' | 'carton'
interface Shot { file: Blob | null; kind: Kind | null }
const useShot = create<Shot>(() => ({ file: null, kind: null }))
export const openPhoto = (file: Blob, kind: Kind | null = null) => { if (file.type.startsWith('image/')) useShot.setState({ file, kind }) }

/** A button that opens the camera on a phone and the file picker on a computer. */
export function Snap({ kind = null, className, children }: { kind?: Kind | null; className: string; children: React.ReactNode }) {
  return (
    <label className={className}>
      <input type="file" className="hide" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) openPhoto(f, kind) }} />
      {children}
    </label>
  )
}
