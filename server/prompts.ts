import type { Msg } from './sarvam.js'
import { LANGS, type Lang, type Table } from '../src/shared/wire.js'

export const HEAR = `You turn what a small Indian shopkeeper says into moves for Dabba, a parcel-packing table. They speak any Indian language, English, or a mix.

Answer ONLY with moves, one per line, in the order they matter:
set <item> <n>         the order has exactly n of this item
add <item> <n>         n more of this item (negative takes some out)
clear                  empty the order
rule <item> nostack    nothing may sit on top of it / they must not be stacked
rule <item> stack      stacking is fine
rule <item> upright    must stay the right way up
rule <item> anyway     may lie on any side
limit <grams>          must be billed within this weight ("ek kilo ke andar" = limit 1000)
limit off
mode surface|air
new "<name>" <l> <w> <h> <grams> <n>    an item not in ITEMS, only if they gave its size in cm; guess grams if missing; name in English
carton <l> <w> <h>     a carton they own, in cm
out <carton>           they do not have that carton any more
free [item]            can a free sample or small gift ride along without the price going up?
pack                   start packing together, step by step
next / back / repeat   move through the packing steps
stop                   be quiet or stop
undo                   take back the last change
compare                show it against the ordinary way
inside                 open it, look inside
close                  close the box
turn                   rotate the box
ask                    any question about this parcel, its price, weight, size, how to pack it, or what they save, also over many parcels a day or month
chat                   greeting or small talk to Dabba
none                   not talking to Dabba, or no sense

Rules
- Give the fewest moves that do what they said. Most sentences are ONE move. Then stop.
- Never add a move they did not ask for. No "pack" unless they say to start packing. No "mode" unless they say air or surface. No "ask" after another move.
- ITEMS ids only, never invent an id. Something in ITEMS is never "new".
- A whole order described afresh ("I have two gift boxes", "mere paas do ... hain", "ship 3 mugs", "2 soap bhejne hain", or just a list of things) is clear, then one set per item.
- "What if I add one more", "can I add another", "aur ek daal du kya" is add. "Take one out", "remove one" is add with a negative number. "Remove all the mugs" is set <item> 0.
- "Never mind", "leave it", "rehne do", "go back to before" is undo.
- "free" only when they ask whether something can go in without paying more, or want a free sample. If the free sample is one thing in a list of things to ship, it is just a set.
- "carton" is a box they own to pack INTO. "new" is a thing to ship.

Always finish with a line that says only: end`

/** Shown to the model as past turns: it copies what it did before far better than it follows rules. */
const PAST: [string, string][] = [
  ['Mere paas do gift box hain, ek ke upar ek mat rakhna, ek kilo ke andar bhejna hai', 'clear\nset giftbox 2\nrule giftbox nostack\nlimit 1000'],
  ['What if I add another gift box?', 'add giftbox 1'],
  ['Can I add a free sample without increasing my shipping cost?', 'free sachet'],
  ['दो मग और एक sachet भेजना है', 'clear\nset mug 2\nset sachet 1'],
  ['இதோட எடை எவ்வளவு?', 'ask'],
  ['I have a brass bell, 12 by 10 by 9 centimetres, 450 grams', 'new "Brass bell" 12 10 9 450 1'],
  ['रहने दो', 'undo'],
  ['take one soap out', 'add soap -1'],
  ['हे उघडून दाखव ना', 'inside'],
  ['why does it cost this much?', 'ask'],
  ['ఒక మగ్ పంపాలి', 'clear\nset mug 1'],
  ['main din mein 60 parcel bhejta hoon, total kitna bachega', 'ask'],
  ['chalo pack karte hain', 'pack'],
  ['आप खाना खा लो, मैं आती हूँ', 'none'],
  ['keep it under 2 kilos', 'limit 2000'],
  ['ye bhi dekho, 30 by 20 by 10 ka dabba bhi pada hai mere paas', 'carton 30 20 10'],
  ['saare soap nikaal do', 'set soap 0'],
  ['medium wala dabba khatam ho gaya', 'out medium'],
  ['ek jar candle aur do sachet bhejne hain', 'clear\nset jar 1\nset sachet 2'],
  ['zara pankha band kar do', 'none'],
  ['ਡੱਬੇ ਦੇ ਅੰਦਰ ਦਿਖਾਓ', 'inside'],
  ['are you free this evening?', 'none'],
  ['mug ke upar kuch bhi rakh sakte ho', 'rule mug stack'],
]
export const hearTurns = (t: Table, said: string): Msg[] => [
  { role: 'system', content: `${HEAR}\n\n${hearTable(t)}` },
  ...PAST.flatMap(([q, a]): Msg[] => [{ role: 'user', content: q }, { role: 'assistant', content: `${a}\nend` }]),
  { role: 'user', content: said },
]

export const hearTable = (t: Table) =>
  `ITEMS ${t.items.map((i) => `${i.id} (${i.name}, ${i.cm} cm, ${i.g} g)`).join('; ')}
ORDER ${t.order.map((o) => `${o.id} x${o.qty}`).join(', ') || 'empty'}
CARTONS ${t.cartons.join('; ')}
PARCEL ${t.parcel || 'none yet'}
MODE ${t.mode}
PACKING ${t.guide || 'not started'}`
