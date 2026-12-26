import { describe, expect, it, test } from 'vitest'
import { gramsIn, inScript, invented, langOf, parseMoves, quick, inStep } from './moves'

const items = new Set(['giftbox', 'mug', 'soap', 'sachet']), boxes = new Set(['small', 'medium'])

test('moves are read line by line, and anything unknown is dropped', () => {
  expect(parseMoves('clear\nset giftbox 2\nrule giftbox nostack\nlimit 1000', items)).toEqual([{ op: 'clear' }, { op: 'set', item: 'giftbox', qty: 2 }, { op: 'rule', item: 'giftbox', rule: 'nostack' }, { op: 'limit', grams: 1000 }])
  expect(parseMoves('add teapot 1\nexplode\nset mug nine', items)).toEqual([])
  expect(parseMoves('- `add mug 1`', items)).toEqual([{ op: 'add', item: 'mug', qty: 1 }])
  expect(parseMoves('new "Brass bell" 12 10 9 450 2', items)).toEqual([{ op: 'new', name: 'Brass bell', l: 12, w: 10, h: 9, grams: 450, qty: 2 }])
  expect(parseMoves('new "Ship" 9000 10 9 450 2\ncarton 1 1 1', items)).toEqual([])
  expect(parseMoves('out medium\nout giant', items, boxes)).toEqual([{ op: 'out', box: 'medium' }])
})
