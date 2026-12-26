import WebSocket from 'ws'
import { MIC_RATE, VOICE_RATE, type Lang } from '../src/shared/wire.js'

const BASE = 'https://api.sarvam.ai'
const key = () => process.env.SARVAM_API_KEY ?? ''
export const hasKey = () => key().length > 10

/** Too many at once, or a hiccup at the other end: wait a moment and try again, twice. */
export async function post(path: string, body: unknown, signal?: AbortSignal, patience = 20_000): Promise<Response> {
  for (let go = 0; ; go++) {
    const late = AbortSignal.timeout(patience)
    const r = await fetch(BASE + path, { method: 'POST', signal: signal ? AbortSignal.any([signal, late]) : late, headers: { 'api-subscription-key': key(), 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if ((r.status !== 429 && r.status < 500) || go === 2) return r
    await r.body?.cancel()
    await new Promise((ok) => setTimeout(ok, 350 * 3 ** go))
  }
}

export interface Msg { role: 'system' | 'user' | 'assistant'; content: string }
interface ChatOpts { maxTokens?: number; temperature?: number; signal?: AbortSignal; stop?: string[]; schema?: { name: string; schema: unknown } }

const chatBody = (messages: Msg[], o: ChatOpts, stream: boolean) => ({
  model: 'sarvam-105b', messages, stream, reasoning_effort: 'none', temperature: o.temperature ?? 0, max_tokens: o.maxTokens ?? 200,
  ...(o.stop ? { stop: o.stop } : {}),
  ...(o.schema ? { response_format: { type: 'json_schema', json_schema: { ...o.schema, strict: true } } } : {}),
})

export async function chat(messages: Msg[], o: ChatOpts = {}): Promise<string> {
  const r = await post('/v2/chat/completions', chatBody(messages, o, false), o.signal, 10_000)
  if (!r.ok) throw new Error(`chat ${r.status}`)
  const j = (await r.json()) as { choices: { message: { content: string | null } }[] }
  return j.choices[0]?.message.content ?? ''
}

export async function* chatStream(messages: Msg[], o: ChatOpts = {}): AsyncGenerator<string> {
  const r = await post('/v2/chat/completions', chatBody(messages, o, true), o.signal, 10_000)
  if (!r.ok || !r.body) throw new Error(`chat ${r.status}`)
  const dec = new TextDecoder()
  let buf = ''
  for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) {
    buf += dec.decode(chunk, { stream: true })
    let cut: number
    while ((cut = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, cut).trim(); buf = buf.slice(cut + 1)
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') return
      const text = (JSON.parse(data) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]?.delta?.content
      if (text) yield text
    }
  }
}

/** Prism answers one yes/no question with a probability. Here: was that sentence meant for us? */
export async function meantForDabba(said: string, before: string, signal?: AbortSignal): Promise<number> {
  const r = await post('/v2/systemone', {
    model: 'sarvam-prism',
    state: `A shopkeeper has a hands-free packing assistant called Dabba listening on the counter. Other people and phone calls are nearby.\nJust before: ${before || 'silence'}\nNow heard: "${said}"`,
    questions: { us: { type: 'noul', instructions: 'Is this sentence meant for the packing assistant: about the order, items, boxes, weight, price, savings, courier, how many parcels they send, packing steps, or a reply to it?' } },
  }, signal)
  if (!r.ok) return 1
  const p = ((await r.json()) as { answers?: { us?: { noul?: number } } }).answers?.us?.noul
  return typeof p === 'number' ? p : 1
}

const VOICES: Record<Lang, [code: string, speaker: string]> = {
  hi: ['hi-IN', 'simran_enhi_customer'], en: ['en-IN', 'simran_en_customer'], ta: ['ta-IN', 'nila_ta_customer'], te: ['te-IN', 'bindu_te_customer'],
  bn: ['bn-IN', 'roopa_bn_conversational'], mr: ['mr-IN', 'ishita_mr_conversational'], gu: ['gu-IN', 'pooja_gu_customer'], kn: ['kn-IN', 'sahana_kn_customer'],
  ml: ['ml-IN', 'sreejith_ml_customer'], pa: ['pa-IN', 'anand_pa_customer'], or: ['od-IN', 'ipsita_or_customer'],
}

/** Raw 16-bit speech, arriving while it is still being made. */
export async function voice(text: string, lang: Lang, signal?: AbortSignal): Promise<AsyncIterable<Uint8Array>> {
  const [language_code, speaker] = VOICES[lang]
  const r = await post('/text-to-speech/stream', {
    text, language_code, speaker, model: 'bulbul:v4-flash', output_audio_codec: 'linear16', speech_sample_rate: VOICE_RATE, pace: 1.06, temperature: 0.6, enable_preprocessing: true,
  }, signal)
  if (!r.ok || !r.body) throw new Error(`voice ${r.status}`)
  return r.body as unknown as AsyncIterable<Uint8Array>
}
