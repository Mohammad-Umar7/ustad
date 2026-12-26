import { expect, test } from 'vitest'
import { measure, measureRound, nudge, REAL, type Marks, type Pt } from './measure'

/** A plain pinhole camera, written separately from the solver on purpose. */
function photo(focal: number, height: number, back: number, size: [number, number, number], turn: number, cardTurn: number, real: readonly [number, number] = REAL[500]) {
  const cam = [0, back, height], aim = [0, 0, 0]
  const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]!), dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i]!, 0)
  const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]
  const unit = (a: number[]) => { const n = Math.hypot(...a); return a.map((v) => v / n) }
  const f = unit(sub(aim, cam)), r = unit(cross(f, [0, 0, 1])), d = cross(f, r)
  const see = (x: number, y: number, z: number): Pt => { const v = sub([x, y, z], cam); return [(focal * dot(v, r)) / dot(v, f), (focal * dot(v, d)) / dot(v, f)] }
  const ring = (l: number, w: number, a: number, cx: number, cy: number) => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => [cx + (Math.cos(a) * i * l - Math.sin(a) * j * w) / 2, cy + (Math.sin(a) * i * l + Math.cos(a) * j * w) / 2] as const)
  const [l, w, h] = size, box = ring(l, w, turn, 0, -30), card = ring(real[0], real[1], cardTurn, 0, w / 2 + 70)
  const top = box.map(([x, y]) => see(x, y, h)), foot = box.map(([x, y]) => see(x, y, 0))
  // The corner furthest from the camera is hidden behind the box.
  const far = box.reduce((m, [, y], i) => (y < box[m]![1] ? i : m), 0)
  const marks: Marks = { ref: card.map(([x, y]) => see(x, y, 0)), real, top, foot: foot.map((p, i) => (i === far ? null : p)) }
  const circle = (d2: number, hh: number) => { const pts: Pt[] = []; for (let i = 0; i < 64; i++) for (const z of [0, hh]) pts.push(see((d2 / 2) * Math.cos((i * Math.PI) / 32), -30 + (d2 / 2) * Math.sin((i * Math.PI) / 32), z)); return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] as [number, number, number, number] }
  return { marks, circle }
}
const near = (got: number, want: number, pct: number, what: string) => expect(Math.abs(got - want) / want, `${what}: got ${got.toFixed(1)}, want ${want}`).toBeLessThan(pct)

const boxes: [number, number, number][] = [[170, 125, 52], [300, 200, 200], [92, 60, 32], [210, 148, 24], [400, 300, 200]]
test('perfect marks give the exact size, for any turn of the box or the note', () => {
  for (const size of boxes) for (const [turn, card] of [[0.5, 0.1], [-0.7, 1.2], [1.1, -0.4]] as const) {
    const far = 1.6 * (size[0] + 150), { marks } = photo(0.75, far * 0.8, far * 0.75, size, turn, card), got = measure(marks)!
    near(got.size.l, size[0], 0.02, `length of ${size}`); near(got.size.w, size[1], 0.02, `width of ${size}`); near(got.size.h, size[2], 0.03, `height of ${size}`)
  }
})
test('a card or an A4 sheet works as well as a note', () => {
  for (const real of [REAL.card, REAL.a4]) {
    const { marks } = photo(0.75, 420, 400, [170, 125, 52], 0.5, 0.2, real), got = measure(marks)!
    near(got.size.l, 170, 0.02, 'length'); near(got.size.w, 125, 0.02, 'width'); near(got.size.h, 52, 0.03, 'height')
  }
})
test('works through a zoom lens too', () => {
  const { marks } = photo(1.5, 700, 650, [170, 125, 52], 0.5, 0.2), got = measure(marks)!
  near(got.size.l, 170, 0.04, 'length'); near(got.size.w, 125, 0.04, 'width'); near(got.size.h, 52, 0.08, 'height')
})
test('the order corners are listed in does not matter', () => {
  const { marks } = photo(0.75, 380, 360, [170, 125, 52], 0.5, 0.2)
  const got = measure({ ...marks, ref: [...marks.ref].reverse(), top: [...marks.top].reverse(), foot: [...marks.foot].reverse() })!
  near(got.size.l, 170, 0.02, 'length'); near(got.size.h, 52, 0.03, 'height')
})
test('shaky marks stay within about a centimetre in ten', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2
  const offs: number[] = []
  for (let k = 0; k < 24; k++) {
    const size = boxes[k % boxes.length]!, far = 1.5 * (size[0] + 150), { marks } = photo(0.75, far * 0.8, far * 0.75, size, rnd(), rnd())
    const shake = (p: Pt): Pt => [p[0] + rnd() * 0.004, p[1] + rnd() * 0.004]
    const got = measure({ ...marks, ref: marks.ref.map(shake), top: marks.top.map((p) => p && shake(p)), foot: marks.foot.map((p) => p && shake(p)) })!
    offs.push(Math.abs(got.size.l - size[0]) / size[0], Math.abs(got.size.w - size[1]) / size[1])
  }
  offs.sort((a, b) => a - b)
  expect(offs[Math.floor(offs.length / 2)]!).toBeLessThan(0.05); expect(offs[Math.floor(offs.length * 0.9)]!).toBeLessThan(0.12)
})
test('one corner in the wrong place is spotted and ignored', () => {
  for (const [side, i] of [['top', 0], ['top', 2], ['foot', 0]] as const) {
    const { marks } = photo(0.75, 380, 360, [170, 125, 52], 0.5, 0.2), k = side === 'foot' ? marks.foot.findIndex(Boolean) : i
    const bad = { ...marks, [side]: marks[side].map((p, j) => (j === k && p ? [p[0] + 0.06, p[1] - 0.05] : p)) } as Marks, got = measure(bad)!
    near(got.size.l, 170, 0.04, `length without ${side} ${k}`); near(got.size.w, 125, 0.04, 'width'); near(got.size.h, 52, 0.08, 'height')
  }
})
test('dragging a corner updates the size from where it was', () => {
  const { marks } = photo(0.75, 380, 360, [170, 125, 52], 0.5, 0.2), off = { ...marks, top: marks.top.map((p, i) => (i === 1 && p ? [p[0] + 0.02, p[1] + 0.01] : p)) } as Marks
  const got = nudge(marks, measure(off)!)!
  near(got.size.l, 170, 0.02, 'length'); near(got.size.w, 125, 0.02, 'width'); near(got.size.h, 52, 0.03, 'height')
})
test('a mug or jar is measured from its outline', () => {
  for (const [d, h] of [[92, 98], [66, 74], [120, 210]] as const) {
    const far = 480 + h, { marks, circle } = photo(0.75, far * 0.75, far * 0.75, [d, d, h], 0, 0.3), got = measureRound(marks.ref, marks.real, circle(d, h))!
    near(got.size.l, d, 0.03, `width of ${d}×${h}`); near(got.size.h, h, 0.05, `height of ${d}×${h}`)
  }
})
