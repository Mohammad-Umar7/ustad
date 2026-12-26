/** The careful reader: Claude Opus looks at one photo and points at corners in pixels. It never says a size. */
import Anthropic from '@anthropic-ai/sdk'
import type { Seen } from '../src/shared/wire.js'

export const hasClaude = () => !!process.env.ANTHROPIC_API_KEY
const EFFORT = ['low', 'medium', 'high', 'xhigh', 'max'] as const
const effort = () => EFFORT.find((e) => e === process.env.PHOTO_EFFORT) ?? 'xhigh'
let client: Anthropic | null = null

type XY = { x: number; y: number }
interface Raw {
  name: string; kind: 'item' | 'carton'; shape: 'box' | 'round'; grams: number | null; fragile: boolean; ref: Seen['ref']
  note_cut_off: boolean; note_corners: XY[]; box_corners: { top: XY; foot: XY | null }[]
  outline: { left: number; top: number; right: number; bottom: number }; body: { left: number; right: number }
}

const ask = (w: number, h: number) => `This photo is ${w} pixels wide and ${h} pixels high. It shows ONE thing on a table, normally with a flat reference lying next to it: a ₹500 note, a bank card, or an A4 sheet. Your points are fed into a camera model that works out the real size of the thing, so an error of a few pixels matters. Give every point in absolute pixels, with one decimal where you can.

- name: plain English name of the thing, 1 to 3 words, like "Clay mug". Use the printed product name if there is one.
- kind: "carton" if it is an empty cardboard box for shipping, else "item".
- shape: "box" if it has a flat top with four corners (box, book, soap bar, packet), "round" if it is a mug, jar, bottle, bowl or anything else.
- grams: net weight printed on it in grams, or null. Never guess.
- fragile: true for glass, ceramic, or anything that breaks easily.
- ref: "500", "card", "a4", or "none" if there is no reference.
- note_cut_off: true if part of the reference is outside the picture, so that not all 4 of its corners can be seen.
- note_corners: the 4 outer corners of the reference, going around it. Use the edge of the paper itself. The printed frame, the coloured panels and the security thread are inside the paper and are not its edge. A ₹500 note is 150 × 66 mm, so once you allow for perspective its long side is about 2.3 times its short side: check that your corners agree. Empty if there is none.
- box_corners: for shape "box", the 4 corners of its top face, going around it, starting with the one lowest in the photo. For each, foot is the point straight below it where that upright edge meets the table, or null if it is hidden behind the thing. If the corners are rounded, give the point where the straight edges would meet. Empty for "round".
- outline: the edges of the whole thing, handles included, shadow left out.
- body: left and right of its main body, without a handle or spout. Same as the outline if it has none.

Before answering, check each corner once more against the edges you can see on both sides of it.`

const point = { type: 'object', additionalProperties: false, required: ['x', 'y'], properties: { x: { type: 'number' }, y: { type: 'number' } } }
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['name', 'kind', 'shape', 'grams', 'fragile', 'ref', 'note_cut_off', 'note_corners', 'box_corners', 'outline', 'body'],
  properties: {
    name: { type: 'string' }, kind: { type: 'string', enum: ['item', 'carton'] }, shape: { type: 'string', enum: ['box', 'round'] },
    grams: { anyOf: [{ type: 'number' }, { type: 'null' }] }, fragile: { type: 'boolean' }, ref: { type: 'string', enum: ['500', 'card', 'a4', 'none'] },
    note_cut_off: { type: 'boolean' }, note_corners: { type: 'array', items: point },
    box_corners: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['top', 'foot'], properties: { top: point, foot: { anyOf: [point, { type: 'null' }] } } } },
    outline: { type: 'object', additionalProperties: false, required: ['left', 'top', 'right', 'bottom'], properties: { left: { type: 'number' }, top: { type: 'number' }, right: { type: 'number' }, bottom: { type: 'number' } } },
    body: { type: 'object', additionalProperties: false, required: ['left', 'right'], properties: { left: { type: 'number' }, right: { type: 'number' } } },
  },
}

/** Width and height, straight from the JPEG's own header. */
export function jpegSize(b: Buffer): [number, number] | null {
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue }
    const m = b[i + 1]!
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
    if (m === 0xff || m === 0x01 || (m >= 0xd0 && m <= 0xd9)) { i += m === 0xff ? 1 : 2; continue }
    i += 2 + b.readUInt16BE(i + 2)
  }
  return null
}
