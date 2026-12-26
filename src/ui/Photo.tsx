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

const LONG = 1280
const open = (file: Blob) => createImageBitmap(file, { imageOrientation: 'from-image' })
/** A piece of the photo, given in shares of its width and height, no longer than LONG. */
function piece(bmp: ImageBitmap, [x, y, w, h]: [number, number, number, number] = [0, 0, 1, 1]) {
  const pw = w * bmp.width, ph = h * bmp.height, s = Math.min(1, LONG / Math.max(pw, ph)), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(pw * s)); c.height = Math.max(1, Math.round(ph * s))
  c.getContext('2d', { willReadFrequently: true })!.drawImage(bmp, x * bmp.width, y * bmp.height, pw, ph, 0, 0, c.width, c.height)
  return c
}
const jpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no jpeg'))), 'image/jpeg', 0.86))
function look(jpg: Blob, signal: AbortSignal): Promise<Seen>
function look(jpg: Blob, signal: AbortSignal, quick: true): Promise<Seen | null>
async function look(jpg: Blob, signal: AbortSignal, quick?: true): Promise<Seen | null> {
  const r = await fetch(`/api/see${quick ? '?quick' : ''}`, { method: 'POST', body: jpg, headers: { 'content-type': 'image/jpeg' }, signal })
  if (!r.ok) throw new Error(String(r.status))
  return r.status === 204 ? null : ((await r.json()) as Seen)
}

type State = 'reading' | 'ready' | 'noscale' | 'cut' | 'failed' | 'broken'
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0]] as const
const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const cm = (mm: number) => (Math.round(mm) / 10).toString()

export function Photo() {
  const { file, kind: asked } = useShot()
  return file ? <Sheet key={(file as File).name + file.size} file={file} asked={asked} /> : null
}
