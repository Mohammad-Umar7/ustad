/** Packing instructions in all eleven languages: right script, no made-up numbers. npm run eval:guide */
import { LANGS, type Lang } from '../src/shared/wire.js'
import { inScript, invented, inStep } from '../src/shared/moves.js'
import { guideTurns } from './prompts.js'
import { chat } from './sarvam.js'

const steps = [
  { do: 'take this box, open it up, fold the bottom flaps and tape the bottom', box: 'Medium, 30 x 20 x 20 cm' },
  { do: 'bubble-wrap it, then put it in, with its long side going front to back', item: 'Candle gift box', where: 'left' },
  { do: 'put it in', item: 'Soap bar', where: 'on top of the others right' },
  { do: 'cut straight down all four corners of the box to this height, then fold the sides there', cut_down_to: '8.4 cm above the table' },
  { do: 'tape it shut and stick the label on; it is done', courier_price: '₹115' },
]
let good = 0, all = 0
const ls = Object.keys(LANGS) as Lang[]
for (let i = 0; i < ls.length; i += 6) await Promise.all(ls.slice(i, i + 6).map(async (l) => {
  const t0 = performance.now(), raw = await chat(guideTurns(l, steps), { maxTokens: 610, schema: { name: 'lines', schema: { type: 'object', additionalProperties: false, required: ['lines'], properties: { lines: { type: 'array', items: { type: 'string' }, minItems: 5, maxItems: 5 } } } } }).catch((e) => String(e))
  let o: string[] = []; try { o = (JSON.parse(raw) as { lines: string[] }).lines; if (!inStep(o, steps)) console.log(l, 'SLID: the app asks again') } catch { console.log(l, 'BROKEN', raw.slice(0, 160)) }
  all += steps.length
  console.log(`${l} ${Math.round(performance.now() - t0)}ms`); o.forEach((x, k) => { const bad = !inScript(x, l) ? 'SCRIPT' : invented(x, steps[k]).length ? 'NUMBER' : ''; if (!bad) good++; console.log('  ', bad, x) })
}))
console.log(`${good}/${all} lines safe`)
