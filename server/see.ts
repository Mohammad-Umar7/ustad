/** Looks at one photo and points: what is it, where are its corners, where is the note next to it. No sizes. */
import { hasClaude, lookClosely } from './claude.js'
import { hasKey, post } from './sarvam.js'
import type { Seen } from '../src/shared/wire.js'

const ASK = `This photo shows ONE thing on a table. A flat reference should lie next to it: a ₹500 note, a card, or an A4 sheet.
Point at corners exactly. Every point is [x, y], 0..1000 across the width and 0..1000 down the height.

- name: plain English name of the thing, 1 to 3 words, like "Clay mug". Use the printed product name if there is one.
- kind: "carton" if it is an empty cardboard box for shipping, else "item".
- shape: "box" if it has a flat top with four corners (box, book, soap bar, packet), "round" if it is a mug, jar, bottle, bowl or anything else.
- grams: net weight printed on it in grams, or null. Never guess.
- fragile: true for glass, ceramic, or anything that breaks easily.
- ref: "500" for a 500 rupee note, "card" for a card, "a4" for a white sheet, "none" if there is nothing.
- refCorners: the reference's 4 corners, going around it. [] if none.
- top: for shape "box", the 4 corners of its top face, going around it clockwise, starting with the one lowest in the photo. For "round": [].
- base: for shape "box", the bottom corners you can see, where its upright edges meet the table. Usually 3: the left one, the one nearest the camera, the right one. Never a corner of the top. For "round": [].
- outline: [left, top, right, bottom] of the whole thing, handles included, shadow left out.
- body: [left, right] of its main body, without a handle or spout. Same as the outline if it has none.`

const pt = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['name', 'kind', 'shape', 'grams', 'fragile', 'ref', 'refCorners', 'top', 'base', 'outline', 'body'],
  properties: {
    name: { type: 'string' }, kind: { enum: ['item', 'carton'] }, shape: { enum: ['box', 'round'] },
    grams: { type: ['number', 'null'] }, fragile: { type: 'boolean' }, ref: { enum: ['500', 'card', 'a4', 'none'] },
    refCorners: { type: 'array', items: pt, maxItems: 4 }, top: { type: 'array', items: pt, maxItems: 4 },
    base: { type: 'array', items: pt, maxItems: 4 }, outline: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 },
    body: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
  },
}

const isPt = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && v >= -50 && v <= 1050)
