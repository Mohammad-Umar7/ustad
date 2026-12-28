import type { IncomingMessage, ServerResponse } from 'node:http'
import { dailyLimit, sameSite } from './guard.js'
import { hasKey } from './sarvam.js'
import { look, readerNow } from './see.js'

const MAX = 900 * 1024
/** Long enough for a careful look, short enough for the host's own limit. */
const PATIENCE = 55_000
const perIp = new Map<string, number[]>()
/** Past this, Sarvam's reader does the whole job until tomorrow. */
const careful = dailyLimit(25, 150)

/** POST one JPEG, get back what it shows and where the corners are. The photo is not stored. */
export async function see(req: IncomingMessage, res: ServerResponse) {
  const done = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)) }
  if (req.method !== 'POST') return done(405, { why: 'post a photo' })
  if (!sameSite(req)) return done(403, { why: 'elsewhere' })
  if (!readerNow()) return done(503, { why: 'offline' })
  // A quick first look only makes sense when somebody slower is going to check it.
  const quick = (req.url ?? '').includes('quick')
  if (quick && !(readerNow() === 'claude' && hasKey())) { res.statusCode = 204; res.end(); return }
  const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0]!, now = Date.now()
  const recent = (perIp.get(ip) ?? []).filter((t) => now - t < 60_000); recent.push(now)
  if (perIp.size > 5000) perIp.clear()
  perIp.set(ip, recent)
  if (recent.length > 24) return done(429, { why: 'busy' })
  const parts: Buffer[] = []; let size = 0
  for await (const c of req) { size += (c as Buffer).length; if (size > MAX) return done(413, { why: 'too big' }); parts.push(c as Buffer) }
  const jpg = Buffer.concat(parts)
  if (jpg[0] !== 0xff || jpg[1] !== 0xd8) return done(415, { why: 'not a jpeg' })
  const sarvam = quick || (readerNow() === 'claude' && hasKey() && !careful(ip))
  try { done(200, await look(jpg, AbortSignal.timeout(PATIENCE), sarvam ? 'sarvam' : undefined)) } catch (e) { console.warn('see', String(e).slice(0, 200)); done(502, { why: 'busy' }) }
}
