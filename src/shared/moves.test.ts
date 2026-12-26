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
test('a question next to a change is answered by the change', () => {
  expect(parseMoves('add giftbox 1\nask', items)).toEqual([{ op: 'add', item: 'giftbox', qty: 1 }])
  expect(parseMoves('clear\nset giftbox 2\nset sachet 1\nfree sachet', items).some((m) => m.op === 'free')).toBe(false)
})
test('a free sample named in a list of things to ship is packed with them', () => {
  expect(parseMoves('clear\nset giftbox 2\nfree sachet', items)).toEqual([{ op: 'clear' }, { op: 'set', item: 'giftbox', qty: 2 }, { op: 'set', item: 'sachet', qty: 1 }])
})
test('short commands skip the model', () => {
  for (const [said, op] of [['next', 'next'], ['हो गया।', 'next'], ['அடுத்து', 'next'], ['फिर से', 'repeat'], ['रुको', 'stop']] as const) expect(quick(said)?.op, said).toBe(op)
  for (const said of ['add one more', 'आगे वाला mug हटा दो', 'what is next to the mug?']) expect(quick(said), said).toBeNull()
})
test('while packing together, loose wording steers the steps', () => {
  for (const [said, op] of [['पिछला वाला फिर से', 'back'], ['ok done', 'next'], ['हाँ हो गया', 'next'], ['say that again', 'repeat'], ['एक बार फिर से बोलो', 'repeat'], ['go back', 'back'], ['ஆயிடுச்சு, அடுத்தது', 'next'], ['ठीक है', 'next']] as const) expect(quick(said, true)?.op, said).toBe(op)
  for (const said of ['add 1 more gift box', 'how much is it?', 'कितना पैसा लगेगा?']) expect(quick(said, true), said).toBeNull()
})
test('weights are understood the way people say them', () => {
  expect(gramsIn('300 gram')).toBe(300); expect(gramsIn('1.2 kilo ka hai')).toBe(1200); expect(gramsIn('आधा किलो')).toBe(500); expect(gramsIn('450 ग्राम है')).toBe(450); expect(gramsIn('पता नहीं')).toBeNull()
})
test('a number that is not in the facts is caught', () => {
  const facts = { price: '₹80', cut: '8 cm high', limit: 'yes, it is billed within 1 kg' }
  expect(invented('₹80 में, 8 cm पर काटो', facts)).toEqual([]); expect(invented('That is ₹85', facts)).toEqual([85])
})
test('the language is told from the letters', () => {
  expect(langOf('ஒரு மக்')).toBe('ta'); expect(langOf('ఒక మగ్')).toBe('te'); expect(langOf('ଗୋଟିଏ')).toBe('or'); expect(langOf('What if I add one more?')).toBe('en')
  expect(inScript('₹80 only', 'ta')).toBe(false); expect(inScript('₹80 தான்', 'ta')).toBe(true)
})

describe('packing lines that slid out of step', () => {
  const steps = [{ do: 'take the box' }, { do: 'cut', cut_down_to: '8.4 cm above the table' }, { do: 'label', courier_price: '₹115' }]
  it('accepts lines that sit where they belong', () => { expect(inStep(['Take the box.', 'Cut down to 8.4 cm.', 'Label it, ₹115.'], steps)).toBe(true) })
  it('notices one step split into two', () => { expect(inStep(['Take the box.', 'Tape the bottom.', 'Cut down to 8.4 cm.'], steps)).toBe(false) })
})
