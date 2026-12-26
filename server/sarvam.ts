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

export interface EarEvents {
  open(): void
  start(): void
  end(): void
  partial(text: string): void
  final(text: string, lang: string): void
  close(failed: boolean): void
}

/** A live line to Saaras. Audio goes in as it is spoken, words come out as they are understood. */
export class Ear {
  private ws: WebSocket
  private ready = false
  private waiting: Buffer[] = []
  private ended = false
  constructor(keyterms: string[], on: EarEvents) {
    const q = new URLSearchParams({
      model: 'saaras:v4', language_code: 'auto', stream_type: 'fast', mode: 'codemix', endpointing: 'vad', encoding: 'linear16', sample_rate: String(MIC_RATE),
      silence_duration_ms: '480', min_speech_duration_ms: '120', prefix_padding_ms: '240', threshold: '0.35', keyterms: JSON.stringify(keyterms.slice(0, 50)),
    })
    this.ws = new WebSocket(`wss://api.sarvam.ai/speech-to-text-realtime/ws?${q}`, { headers: { 'api-subscription-key': key() } })
    this.ws.on('message', (d) => {
      let m: { event: string; text?: string; language?: string }
      try { m = JSON.parse(String(d)) as typeof m } catch { return }
      if (m.event === 'session.begin') { this.ready = true; for (const b of this.waiting) this.push(b); this.waiting = []; on.open() }
      else if (m.event === 'vad.speech_start') on.start()
      else if (m.event === 'vad.speech_end') on.end()
      else if (m.event === 'transcript.partial') on.partial(m.text ?? '')
      else if (m.event === 'transcript.final') {
        on.final(m.text ?? '', m.language ?? '')
        // The next sentence may be in another language. Listen with fresh ears.
        this.tune({ language_code: 'auto' })
      }
    })
    this.ws.on('error', (e) => console.warn('ear', e.message))
    this.ws.on('close', (code, why) => { if (!this.ended && !this.ready) console.warn('ear closed', code, String(why)); if (!this.ended) on.close(!this.ready); this.ended = true })
  }
  push(pcm: Buffer) {
    if (!this.ready) { if (this.waiting.length < 100) this.waiting.push(pcm); return }
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ event: 'audio_input', audio: pcm.toString('base64') }))
  }
  /** Harder to interrupt by accident while Dabba itself is talking. */
  strict(on: boolean) {
    this.tune({ threshold: on ? 0.6 : 0.35, min_speech_duration_ms: on ? 260 : 120 })
  }
  private tune(c: Record<string, unknown>) { if (this.ready && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ event: 'config.update', ...c })) }
  close() {
    this.ended = true
    if (this.ws.readyState === WebSocket.OPEN) { this.ws.send('{"event":"end"}'); setTimeout(() => this.ws.close(), 400) } else this.ws.terminate()
  }
}
