/** Ten ordinary orders through the real solver, written to docs/TEN_ORDERS.md. npm run report */
import { writeFileSync } from 'node:fs'
import { audit, solve } from '../src/engine/pack.js'
import { SURFACE } from '../src/engine/courier.js'
import { CARTONS, PRODUCTS } from '../src/engine/shop.js'

const ORDERS: [string, Record<string, number>][] = [
  ['Two candle gift boxes', { giftbox: 2 }], ['Two gift boxes and a free sachet', { giftbox: 2, sachet: 1 }], ['One gift box', { giftbox: 1 }], ['Three gift boxes', { giftbox: 3 }],
  ['One clay mug', { mug: 1 }], ['Two mugs', { mug: 2 }], ['A mug and three soaps', { mug: 1, soap: 3 }], ['Two jar candles', { jar: 2 }], ['Two diaries', { diary: 2 }], ['Six soaps', { soap: 6 }],
]
const cm = (mm: number) => String(+(mm / 10).toFixed(1)), rows: string[] = []
let before = 0, after = 0, none = 0
for (const [what, items] of ORDERS) {
  const order = Object.entries(items).map(([productId, qty]) => ({ productId, qty }))
  const s = solve({ order, products: PRODUCTS, cartons: CARTONS, courier: SURFACE }), p = s.best!, u = s.before!
  const wrong = audit(p, order, PRODUCTS); if (wrong.length) throw new Error(`${what}: ${wrong.join('; ')}`)
  const name = (id: string) => CARTONS.find((c) => c.id === id)!.name, saved = u.bill.cost - p.bill.cost
  before += u.bill.cost; after += p.bill.cost; if (!saved) none++
  rows.push(`| ${what} | ${name(u.cartonId)}, uncut | ₹${u.bill.cost} | ${name(p.cartonId)}${p.cutTo === null ? ', uncut' : `, cut to ${cm(p.cutTo)} cm`} | ${Math.round(p.bill.actual)} g / ${Math.round(p.bill.volumetric)} g | ₹${p.bill.cost} | ${saved ? `₹${saved}` : 'nothing'} |`)
}
const md = `# Ten orders

Made by \`npm run report\` from the same solver the app uses. Every packing is re-checked by a separate set of rules (inside the box, nothing overlapping, nothing on top of "nothing on top" items, everything supported).

- **Without cutting** is the cheapest way to ship the order in the boxes the shop already owns, packed just as well but left at full height. It is not a deliberately bad box.
- **Rates are examples**: ₹${SURFACE.firstSlab} for the first 500 g and ₹${SURFACE.nextSlab} for each 500 g after that, on the higher of real weight and size weight (L × W × H ÷ ${SURFACE.divisor}). Put your own courier's rates in the app and the numbers change.
- Boxes: ${CARTONS.map((c) => `${c.name} ${cm(c.outer.l)} × ${cm(c.outer.w)} × ${cm(c.outer.h)} cm`).join(', ')}.

| Order | Without cutting | Cost | With Dabba | On the scale / by size | Cost | Saved |
|---|---|---|---|---|---|---|
${rows.join('\n')}
| **All ten** | | **₹${before}** | | | **₹${after}** | **₹${before - after}** |

Dabba saves nothing on ${none} of these ten, and says so in the app instead of inventing a saving.

These are calculated, not measured with a tape and a scale.
`
writeFileSync('docs/TEN_ORDERS.md', md); console.log(md)
