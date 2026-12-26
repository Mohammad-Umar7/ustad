/**
 * Photos of things whose real size is known: how close does Dabba get?
 * npm run eval:see [-- folder [names…]]. READER=claude or READER=sarvam picks who looks.
 * The photos in test/photos are rendered, not taken with a camera.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import jpeg from 'jpeg-js'
import { sizeUp } from '../src/measure/size-up.js'
import { type Reader, look, readerNow } from './see.js'

const reader = process.env.READER as Reader | undefined
const [dir = 'test/photos', ...only] = process.argv.slice(2)
const truth = JSON.parse(readFileSync(`${dir}/truth.json`, 'utf8')) as Record<string, { size: [number, number, number] }>
const cut = (img: { data: Uint8Array; width: number }, [x, y, w, h]: readonly [number, number, number, number]) => {
  const data = Buffer.alloc(w * h * 4); for (let r = 0; r < h; r++) data.set(img.data.subarray(((y + r) * img.width + x) * 4, ((y + r) * img.width + x + w) * 4), r * w * 4)
  return Buffer.from(jpeg.encode({ data, width: w, height: h }, 88).data)
}
const names = only.length ? only : Object.keys(truth), offs: number[] = [], trusted: number[] = [], kept: unknown[] = []
for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map(async (n) => {
  const file = readFileSync(`${dir}/${n}.jpg`), real = truth[n]!.size, t0 = performance.now()
  try {
    const img = jpeg.decode(file, { useTArray: true }), px = { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height }
    const who = reader ?? readerNow() ?? undefined; let first = 0
    // Exactly what the app does, unless one reader was picked.
    const { seen, got, closer } = await sizeUp(px, { careful: (part) => look(part ? cut(img, part) : file, undefined, who), quick: async () => (!reader && who === 'claude' ? look(file, undefined, 'sarvam') : null) }, { quick: () => { first = Math.round(performance.now() - t0) } })
    const ms = Math.round(performance.now() - t0); kept.push([n, seen])
    if (!got) { console.log(n.padEnd(8), 'found nothing to take a scale from'); return }
    const g = [got.found.size.l, got.found.size.w, got.found.size.h], off = g.map((v, k) => Math.abs(v - real[k]!) / 10)
    offs.push(...off); if (got.sure) trusted.push(...off)
    console.log(n.padEnd(8), `${ms}ms`.padEnd(7), `"${seen.name}" ${seen.kind}`.padEnd(28), g.map((v) => (v / 10).toFixed(1)).join(' x ').padEnd(20), 'real', real.map((v) => v / 10).join(' x ').padEnd(18), first ? `shown at ${first}ms` : '', closer ? 'went closer' : '', got.sure ? '' : 'asks the seller to check')
  } catch (e) { console.log(n, 'FAILED', String(e).slice(0, 200)) }
}))
const say = (what: string, v: number[]) => { v.sort((a, b) => a - b); if (v.length) console.log(`${what}: ${v.length} sides, middle miss ${v[v.length >> 1]!.toFixed(1)} cm, worst ${v.at(-1)!.toFixed(1)} cm`) }
say('all', offs); say('when it says it is sure', trusted)
if (process.env.KEEP) writeFileSync(process.env.KEEP, JSON.stringify(kept))
