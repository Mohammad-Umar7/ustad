import { expect, test } from 'vitest'
import { pair } from './see.js'

test('bottom corners are matched to the top corner above them, whatever order they come in', () => {
  const top: [number, number][] = [[360, 398], [464, 277], [691, 366], [588, 487]], want = [[372, 484], null, [685, 455], [608, 605]]
  expect(pair(top, [[608, 605], [372, 484], [685, 455]], [360, 277, 691, 605])).toEqual(want)
  expect(pair(top, [[685, 455], [608, 605], [360, 398], [372, 484]], [360, 277, 691, 605])).toEqual(want)
})
test('with no bottom corners at all, the outline still says where the nearest one stands', () => {
  expect(pair([[360, 398], [464, 277], [691, 366], [588, 487]], [], [360, 277, 691, 605])).toEqual([null, null, null, [588, 605]])
})
