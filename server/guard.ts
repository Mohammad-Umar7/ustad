import type { IncomingMessage } from 'node:http'

/** Only pages served from this same address may talk to it, so nobody else can spend the key. */
export const sameSite = (req: IncomingMessage) => {
  const from = req.headers.origin; if (!from) return false
  try { return [req.headers['x-forwarded-host'], req.headers.host].includes(new URL(from).host) } catch { return false }
}

const DAY = 86_400_000
/** Careful photo looks cost real money. So many a day for one person, and so many for everybody together. */
export function dailyLimit(each: number, all: number) {
  let since = 0, total = 0
  const used = new Map<string, number>()
  return (who: string, now = Date.now()) => {
    if (now - since >= DAY) { since = now; total = 0; used.clear() }
    const mine = used.get(who) ?? 0
    if (mine >= each || total >= all) return false
    used.set(who, mine + 1); total++
    return true
  }
}
