import type { IncomingMessage } from 'node:http'

/** Only pages served from this same address may talk to it, so nobody else can spend the key. */
export const sameSite = (req: IncomingMessage) => {
  const from = req.headers.origin; if (!from) return false
  try { return [req.headers['x-forwarded-host'], req.headers.host].includes(new URL(from).host) } catch { return false }
}
