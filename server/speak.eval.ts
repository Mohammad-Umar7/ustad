/** Reads Dabba's replies in every language and checks that no number was made up. */
import { inScript, invented } from '../src/shared/moves.js'
import { LANGS, type Lang } from '../src/shared/wire.js'
import { speakTurns } from './prompts.js'
import { chat } from './sarvam.js'

const third = { did: 'added 1 Candle gift box', box: 'Large', cut_and_fold_box_down_to: '8 cm high', price: '₹150', price_change: 'up ₹70, it was ₹80', problem: 'the extra Candle gift box is 12.9 cm short of room in the Medium box, so it moves to the Large box', their_limit: 'no, it cannot go under 1 kg, the least possible is 2 kg' }
const why = { box: 'Medium', order: '2 Candle gift box', box_size: '30 × 20 × 20 cm before cutting', cut_and_fold_box_down_to: '8 cm high', price: '₹80', saved: '₹105', why_this_price: 'couriers charge for size or weight, whichever is more. This size counts as 0.96 kg, the scale says 900 g, and the higher one is rounded up to 1 kg', room_left: 'it can get 0.3 cm taller or 100 g heavier before the price jumps to ₹115', sent_by: 'surface', answer: 'answer what they asked using these facts' }
const honest = { did: 'order has 1 Clay mug', box: 'Small', cutting: 'no need to cut this box', price: '₹80', saved: 'nothing, this was already the cheapest way' }
const said: [string, Record<string, unknown>][] = [['What if I add another gift box?', third], ['Why am I billed one kilo when it weighs 900 grams?', why], ['Just one mug to ship', honest]]
const [part, of] = (process.argv[2] ?? '1/1').split('/').map(Number) as [number, number]
const jobs = (Object.keys(LANGS) as Lang[]).flatMap((l) => said.map(([q, f]) => ({ l, q, f }))).filter((_, i) => i % of === part - 1)
let bad = 0
for (const { l, q, f } of jobs) {
  await new Promise((ok) => setTimeout(ok, 700))
  const t0 = performance.now(), text = (await chat(speakTurns(l, q, f), { maxTokens: 120, temperature: 0.3 })).trim(), wrong = invented(text, f)
  const odd = !inScript(text, l)
  if (wrong.length || odd) bad++
  console.log(`${wrong.length ? `MADE UP ${wrong.join()}` : odd ? 'WRONG SCRIPT' : 'ok'} ${l} ${Math.round(performance.now() - t0)}ms  ${text}`)
}
console.log(`${jobs.length - bad}/${jobs.length} safe`)
