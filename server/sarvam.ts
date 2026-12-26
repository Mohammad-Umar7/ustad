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
