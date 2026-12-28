/** Copies the keys in .env.local to this project on Vercel. Shows the names, never the values. */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const file = process.argv[2] ?? '.env.local', wanted = process.argv.length > 3 ? process.argv.slice(3) : ['SARVAM_API_KEY', 'ANTHROPIC_API_KEY']
const have = Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^(["'])(.*)\1$/, '$2')]))
let bad = 0
for (const name of wanted) {
  if (!have[name]) { console.log(`${name}: not in ${file}, skipped`); continue }
  // The names are fixed words and the value goes in through stdin, so nothing secret is on the command line.
  if (!/^[A-Z0-9_]+$/.test(name)) throw new Error('odd name')
  const r = spawnSync(`vercel env add ${name} production --sensitive --force`, { shell: true, input: have[name], encoding: 'utf8' })
  if (r.status) bad++
  console.log(`${name}: ${r.status ? `failed. ${(r.stderr ?? '').split('\n').filter((l) => /error/i.test(l)).join(' ').slice(0, 200)}` : 'sent'}`)
}
process.exit(bad ? 1 : 0)
