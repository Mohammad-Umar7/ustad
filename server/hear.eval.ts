/** Runs real sentences through the real model: npm run eval */
import { langOf, type Move, parseMoves } from '../src/shared/moves.js'
import { hearTurns } from './prompts.js'
import { chat } from './sarvam.js'
import { PRODUCTS } from '../src/engine/shop.js'

const table = {
  items: PRODUCTS.map((p) => ({ id: p.id, name: p.name, cm: `${p.size.l / 10}x${p.size.w / 10}x${p.size.h / 10}`, g: p.weight })),
  order: [{ id: 'giftbox', qty: 2 }], cartons: ['small 22x15x12', 'medium 30x20x20', 'large 40x30x20'], parcel: 'Medium cut to 8 cm, billed 1 kg, ₹80', guide: '', mode: 'surface',
}
const cases: [string, string, string][] = [
  ['मेरे पास दो candle gift boxes हैं। दोनों को एक दूसरे के ऊपर मत रखना। 1 kg के अंदर भेजना है।', 'hi', 'clear|set giftbox 2|rule giftbox nostack|limit 1000'],
  ['Can I add a free sample without increasing my shipping cost?', 'en', 'free sachet'],
  ['What if I add another gift box?', 'en', 'add giftbox 1'],
  ['ek aur gift box daal du kya', 'hi', 'add giftbox 1'],
  ['चलो पैक करना शुरू करते हैं', 'hi', 'pack'],
  ['रहने दो, वो वाला हटा दो', 'hi', 'undo'],
  ['एक मग और दो साबुन भेजने हैं', 'hi', 'clear|set mug 1|set soap 2'],
  ['இரண்டு மெழுகுவர்த்தி gift box அனுப்பணும்', 'ta', 'clear|set giftbox 2'],
  ['ఇంకో రెండు సబ్బులు add చెయ్యి', 'te', 'add soap 2'],
  ['ఇది ఎంత ఖర్చు అవుతుంది?', 'te', 'ask'],
  ['একটা ডায়েরি আর একটা জার ক্যান্ডেল পাঠাতে হবে', 'bn', 'clear|set diary 1|set jar 1'],
  ['हे air ने पाठवलं तर किती पडेल?', 'mr', 'mode air'],
  ['આમાં free sample મૂકી શકાય?', 'gu', 'free sachet'],
  ['ಇನ್ನೊಂದು gift box ಸೇರಿಸಿದರೆ ಏನಾಗುತ್ತೆ?', 'kn', 'add giftbox 1'],
  ['ഒരു മഗ്ഗ് കൂടി ചേർക്കൂ', 'ml', 'add mug 1'],
  ['ਇਹ ਡੱਬਾ ਖੋਲ੍ਹ ਕੇ ਦਿਖਾਓ', 'pa', 'inside'],
  ['ଆଉ ଗୋଟିଏ gift box ଯୋଡ଼', 'or', 'add giftbox 1'],
  ['अरे सुनो, दरवाज़ा बंद कर दो', 'hi', 'none'],
  ['I ran out of the large boxes', 'en', 'out large'],
  ['कल शादी में 40 लोग आएंगे', 'hi', 'none'],
  ['रोज़ के 40 ऑर्डर हैं, कितना बचेगा?', 'hi', 'ask'],
  ['महीने में 500 पार्सल भेजता हूँ, कितना फायदा?', 'hi', 'ask'],
  ['I send 40 of these a day, how much do I save?', 'en', 'ask'],
  ['roz 25 parcel jaate hain, mahine ka kitna bachega', 'hi', 'ask'],
  ['छोटा वाला box ख़त्म हो गया है', 'hi', 'out small'],
  ['மீடியம் பாக்ஸ் தீர்ந்து போச்சு', 'ta', 'out medium'],
  ['I have a wooden lamp, 25 by 18 by 12 centimetres, about 600 grams', 'en', 'new "Wooden lamp" 25 18 12 600 1'],
  ['why is it charging me for one kilo when it weighs 900 grams?', 'en', 'ask'],
  ['normal box se compare karke dikhao', 'hi', 'compare'],
  ['gift box ke upar rakh sakte ho, koi problem nahi', 'hi', 'rule giftbox stack'],
  ['mere paas ek 25 by 20 by 10 ka carton bhi hai', 'hi', 'carton 25 20 10'],
  ['हैलो डब्बा, कैसे हो?', 'hi', 'chat'],
  ['do gift box, ek mug aur ek free sample', 'hi', 'clear|set giftbox 2|set mug 1|set sachet 1'],
  ['take one gift box out', 'en', 'add giftbox -1'],
  ['हवाई जहाज़ से भेजना है', 'hi', 'mode air'],
  ['saare mug hata do', 'hi', 'set mug 0'],
  ['how do I fold the top?', 'en', 'ask'],
  ['are you coming for lunch today?', 'en', 'none'],
  ['ఒక డైరీ పంపాలి', 'te', 'clear|set diary 1'],
  ['turn the box around', 'en', 'turn'],
  ['हे उघडून दाखव', 'mr', 'inside'],
  ['make it under 500 grams', 'en', 'limit 500'],
]
const [part, of] = (process.argv[2] ?? '1/1').split('/').map(Number) as [number, number]
const known = new Set(PRODUCTS.map((p) => p.id))
const times: number[] = []
let ok = 0
await Promise.all([0].map(async () => {
  for (let i = part - 1; i < cases.length; i += of) {
    const [said, lang, want] = cases[i]!
    await new Promise((ok) => setTimeout(ok, 850))
    const t0 = performance.now()
    const raw = await chat(hearTurns(table, said), { maxTokens: 120, stop: ['end'] })
    const ms = performance.now() - t0; times.push(ms)
    const got = parseMoves(raw, known, new Set(['small', 'medium', 'large']))
    const flat = (m: Move) => Object.values(m).map((v) => (typeof v === 'string' && v.includes(' ') ? `"${v}"` : v ?? '')).join(' ').trim()
    const line = got.map(flat).join('|')
    const spoke = langOf(said)
    const good = line === want && spoke === lang
    if (good) ok++
    console.log(`${good ? 'ok  ' : 'MISS'} ${Math.round(ms)}ms  ${said.slice(0, 60)}${good ? '' : `\n       want ${lang} ${want}\n       got  ${spoke} ${line}`}`)
  }
}))
times.sort((a, b) => a - b)
console.log(`${ok}/${times.length} exact · median ${Math.round(times[times.length >> 1]!)} ms`)
export {}
