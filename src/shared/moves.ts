import type { Product } from '../engine/types.js'

/**
 * The little language the model speaks to the app. One move per line, plain words.
 * It is about a quarter of the tokens of the same thing in JSON, so the box starts
 * moving sooner, and anything that does not parse is simply dropped.
 */
export type Move =
  | { op: 'set'; item: string; qty: number }
  | { op: 'add'; item: string; qty: number }
  | { op: 'clear' }
  | { op: 'rule'; item: string; rule: 'nostack' | 'stack' | 'upright' | 'anyway' }
  | { op: 'limit'; grams: number | null }
  | { op: 'mode'; mode: 'surface' | 'air' }
  | { op: 'new'; name: string; l: number; w: number; h: number; grams: number; qty: number; also?: Partial<Product> }
  | { op: 'carton'; l: number; w: number; h: number }
  | { op: 'out'; box: string }
  | { op: 'free'; item: string | null }
  | { op: 'pack' | 'next' | 'back' | 'repeat' | 'stop' | 'undo' | 'compare' | 'inside' | 'close' | 'turn' | 'ask' | 'chat' | 'none' }

const BARE = new Set(['pack', 'next', 'back', 'repeat', 'stop', 'undo', 'compare', 'inside', 'close', 'turn', 'ask', 'chat', 'none'])
const num = (s: string | undefined, lo: number, hi: number) => {
  const n = Number(s)
  return s !== undefined && Number.isFinite(n) && n >= lo && n <= hi ? n : null
}

/** `known` is the list of item ids and `boxes` of box ids; a move about anything else is thrown away. */
export function parseMoves(text: string, known: Set<string>, boxes = new Set<string>()): Move[] {
  const moves: Move[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^[-*`\s]+|`+$/g, '')
    if (!line) continue
    const named = line.match(/^new\s+"([^"]{1,40})"\s+(.+)$/)
    if (named) {
      const [l, w, h, g, q] = named[2]!.split(/\s+/)
      const dims = [l, w, h].map((v) => num(v, 0.3, 120)), grams = num(g, 1, 30_000)
      if (dims.every((d) => d !== null) && grams !== null)
        moves.push({ op: 'new', name: named[1]!, l: dims[0]!, w: dims[1]!, h: dims[2]!, grams, qty: Math.round(num(q, 0, 60) ?? 1) })
      continue
    }
    const [op = '', a, b, c] = line.split(/\s+/)
    if (op === 'set' || op === 'add') {
      const qty = num(b, op === 'set' ? 0 : -60, 60)
      if (a && known.has(a) && qty !== null) moves.push({ op, item: a, qty: Math.round(qty) })
    } else if (op === 'clear') moves.push({ op })
    else if (op === 'rule') {
      if (a && known.has(a) && (b === 'nostack' || b === 'stack' || b === 'upright' || b === 'anyway')) moves.push({ op, item: a, rule: b })
    } else if (op === 'limit') { const g = num(a, 50, 50_000); if (g !== null || a === 'off') moves.push({ op, grams: g }) }
    else if (op === 'mode') { if (a === 'surface' || a === 'air') moves.push({ op, mode: a }) }
    else if (op === 'carton') { const d = [a, b, c].map((v) => num(v, 5, 120)); if (d.every((v) => v !== null)) moves.push({ op, l: d[0]!, w: d[1]!, h: d[2]! }) }
    else if (op === 'out') { if (a && boxes.has(a)) moves.push({ op, box: a }) }
    else if (op === 'free') moves.push({ op, item: a && known.has(a) ? a : null })
    else if (op === 'open' || op === 'show' || op === 'look') moves.push({ op: 'inside' })
    else if (BARE.has(op)) moves.push({ op } as Move)
  }
  // "Two boxes and a free sample" lists the sample; it does not also ask about it.
  if (moves.some((m) => m.op === 'set' && m.qty > 0)) for (let i = moves.length - 1; i >= 0; i--) { const f = moves[i]!; if (f.op !== 'free') continue; if (f.item && !moves.some((m) => m.op === 'set' && m.item === f.item)) moves[i] = { op: 'set', item: f.item, qty: 1 }; else moves.splice(i, 1) }
  // A question on top of a change is answered by showing the change.
  const doing = moves.some((m) => m.op !== 'ask' && m.op !== 'chat' && m.op !== 'none')
  return doing ? moves.filter((m) => m.op !== 'ask' && m.op !== 'chat' && m.op !== 'none') : moves.slice(0, 1)
}

const SCRIPTS: [RegExp, string][] = [
  [/[\u0B80-\u0BFF]/, 'ta'], [/[\u0C00-\u0C7F]/, 'te'], [/[\u0980-\u09FF]/, 'bn'], [/[\u0A80-\u0AFF]/, 'gu'], [/[\u0C80-\u0CFF]/, 'kn'], [/[\u0D00-\u0D7F]/, 'ml'], [/[\u0A00-\u0A7F]/, 'pa'], [/[\u0B00-\u0B7F]/, 'or'],
]
const MARATHI = /(^|\s)(आहे|आहेत|नाही|हे|मला|माझ्याकडे|किती|पडेल|पाठव\S*|दाखव\S*|उघड\S*|ठेव\S*|मध्ये|आणि|काय|करा|चला|सांग\S*|दोन|तर)(?=\s|$|[?.!,])/
const HINGLISH = /\b(hai|hain|ka|ki|ke|ko|mein|mai|nahi|nahin|mat|aur|ek|teen|kya|kitna|kitne|kitni|mere|mera|paas|bhej\w*|dikha\w*|hata\w*|nikaal\w*|nikal\w*|daal\w*|dal|karo|karke|karna|kar|rakh\w*|upar|andar|dabba|dabbe|wala|wali|chalo|rehne|isko|usko|yeh|ye|bhi|kaise|aap|tum|bas|theek|accha)\b/i
/** Which language to answer in. `heard` is what the speech model reported, if they spoke. */
export function langOf(text: string, heard = ''): string {
  const script = SCRIPTS.find(([re]) => re.test(text))?.[1]
  if (script) return script
  if (/[\u0900-\u097F]/.test(text)) return heard === 'mr' || (!heard && MARATHI.test(text)) ? 'mr' : 'hi'
  return heard && heard !== 'en' ? heard : HINGLISH.test(text) ? 'hi' : 'en'
}

/** Did it answer in the right script? Any Indian language has to show at least some of its own letters. */
export const inScript = (text: string, lang: string) => lang === 'en' || (lang === 'hi' || lang === 'mr' ? /[\u0900-\u097F]/.test(text) : SCRIPTS.some(([re, l]) => l === lang && re.test(text)))

/** Every number a sentence says out loud. Indian-script digits count too. */
export function numbersIn(text: string): number[] {
  const latin = text.replace(/[\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F]/g, (d) => String((d.charCodeAt(0) - 0x66) & 0xf))
  return (latin.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, ''))).filter(Number.isFinite)
}

/** Which numbers in a reply were never in the facts? An empty list means it is safe to say. */
export function invented(reply: string, facts: unknown): number[] {
  const ok = new Set(numbersIn(JSON.stringify(facts)).map((n) => n.toFixed(2)))
  for (const n of [1, 2]) ok.add(n.toFixed(2))
  return numbersIn(reply).filter((n) => !ok.has(n.toFixed(2)))
}

/**
 * Do these packing lines still belong to these steps? Now and then the model splits one step in two and
 * everything after it slides along. The cutting height and the price have to turn up in their own lines.
 */
export const inStep = (lines: string[], steps: Record<string, unknown>[]) => lines.length === steps.length && steps.every((s, i) => {
  const key = s.cut_down_to ?? s.courier_price; if (key === undefined) return true
  const n = numbersIn(String(key))[0]; return n === undefined || numbersIn(lines[i]!).some((x) => Math.abs(x - n) < 0.001)
})

/** Words people say a hundred times while packing. No need to ask a model. */
const QUICK: [RegExp, Move['op']][] = [
  [/^(next|next step|agla|aage|aagey|ho gaya|hogaya|done|ok next|अगला|आगे|हो गया|हो गयी|हो गई|आगे बढ़ो|अगला स्टेप|next करो|அடுத்து|அடுத்தது|తర్వాత|తరువాత|ಮುಂದೆ|ಮುಂದಿನದು|അടുത്തത്|পরের|পরেরটা|এরপর|આગળ|पुढे|पुढचा|ਅੱਗੇ|ਅਗਲਾ|ପରବର୍ତ୍ତୀ)$/i, 'next'],
  [/^(repeat|again|phir se|fir se|dobara|फिर से|दोबारा|एक बार फिर|மீண்டும்|మళ్ళీ|ಮತ್ತೆ|വീണ്ടും|আবার|ફરીથી|पुन्हा|ਫਿਰ ਤੋਂ)$/i, 'repeat'],
  [/^(back|previous|peeche|pichhla|पीछे|पिछला|वापस)$/i, 'back'],
  [/^(stop|bas|ruko|chup|रुको|बस|चुप|रुक जाओ|நிறுத்து|ఆపు|ನಿಲ್ಲಿಸು|নামা|থামো|થોભો|थांबा|ਰੁਕੋ)$/i, 'stop'],
]
/** While packing together, short remarks steer the steps, however they are worded. Order matters: "the last one again" goes back. */
const STEER: [RegExp, Move['op']][] = [
  [/go back|previous|last step|before that|pichhl|pichl|peeche|पिछल|पीछे|मागे|मागच|முந்தைய|முன்னாடி|వెనక్కి|మునుపటి|ಹಿಂದಿನ|ಹಿಂದೆ|മുമ്പത്തെ|പിന്നോട്ട്|আগের|পিছনে|પાછળ|પાછલ|ਪਿਛਲ|ਪਿੱਛੇ|ପଛ/i, 'back'],
  [/again|repeat|once more|say that|phir se|fir se|dobara|फिर से|दोबारा|पुन्हा|மறுபடி|மீண்டும்|மళ్లీ|మళ్ళీ|ಮತ್ತೆ|ഒന്നുകൂടി|വീണ്ടും|আবার|ફરી|ਫਿਰ ਤੋਂ|ਦੁਬਾਰਾ|ପୁଣି/i, 'repeat'],
  [/^(ok(ay)?|yes|haan?|हाँ|हां|ठीक है|theek hai|ho|हो|சரி|సరే|ಸರಿ|ശരി|ঠিক আছে|બરાબર|ਠੀਕ ਹੈ|ଠିକ ଅଛି)(?=[\s,]|$)|next|done|what now|ho ga?ya|kar diya|aage|agla|हो गया|हो गई|कर दिया|कर लिया|आगे|अगल|झालं|झाले|पुढे|பண்ணிட்டேன்|முடிஞ்ச|அடுத்த|అయిపోయింది|అయింది|తర్వాత|ಆಯ್ತು|ಮುಂದ|കഴിഞ്ഞു|അടുത്ത|হয়ে গেছে|পরের|થઈ ગયું|આગળ|ਹੋ ਗਿਆ|ਅੱਗੇ|ਅਗਲ|ହୋଇଗଲା|ପର/i, 'next'],
]
/** Commands so common they should not wait for a model. */
export function quick(text: string, guiding = false): Move | null {
  const t = text.trim().replace(/[.!?,।|]+$/g, '').trim()
  const hit = QUICK.find(([re]) => re.test(t)) ?? (guiding && t.length < 32 && !/\d/.test(t) ? STEER.find(([re]) => re.test(t)) : undefined)
  return hit ? ({ op: hit[1] } as Move) : null
}

const KILO = /kg|kilo|किलो|केजी|கிலோ|కిలో|কিলো|কেজি|કિલો|ಕಿಲೋ|കിലോ|ਕਿਲੋ|କିଲୋ/i
/** "300 gram", "1.2 kilo", "आधा किलो": how many grams somebody just said, or null. */
export function gramsIn(text: string): number | null {
  const kilo = KILO.test(text), n = numbersIn(text)[0]
  if (n === undefined) return kilo && /half|आधा|अर्धा|aadha|adha|অর্ধেক|আধা|અડધો|ਅੱਧਾ|ಅರ್ಧ|అర|அரை|അര|ଅଧ/i.test(text) ? 500 : null
  const g = kilo ? n * 1000 : n
  return g >= 1 && g <= 30_000 ? Math.round(g) : null
}
