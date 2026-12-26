/** Foley made from filtered noise and a couple of sines. No samples to download. */
let ctx: AudioContext | null = null
let out: GainNode | null = null
let on = true
let noise: AudioBuffer | null = null

export function unlockSound() {
  if (!ctx) {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  void ctx.resume()
  return ctx
}
export const setSound = (v: boolean) => { on = v }
/** Duck under speech so the two never fight. */
export const duck = (v: boolean) => { if (ctx && out) out.gain.setTargetAtTime(v ? 0.16 : 0.5, ctx.currentTime, 0.08) }

function hiss(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', to = freq, attack = 0.004) {
  if (!ctx || !out || !noise) return
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q
  f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02)
}
function thud(freq: number, dur: number, gain: number) {
  if (!ctx || !out) return
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain()
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + dur)
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02)
}
export type Foley = 'slide' | 'pop' | 'land' | 'drop' | 'wrap' | 'cut' | 'fold' | 'tape' | 'slap' | 'tick' | 'clash' | 'step'
export function foley(n: Foley) {
  if (!on || !ctx || ctx.state !== 'running') return
  switch (n) {
    case 'slide': return hiss(0.5, 900, 0.7, 0.05, 'bandpass', 420, 0.12)
    case 'pop': hiss(0.13, 1500, 0.8, 0.16, 'bandpass', 500); return thud(150, 0.12, 0.14)
    case 'land': hiss(0.1, 700, 0.6, 0.18, 'lowpass', 200); return thud(92, 0.17, 0.32)
    case 'drop': hiss(0.07, 900, 0.6, 0.1, 'lowpass', 260); return thud(128, 0.11, 0.2)
    case 'wrap': return hiss(0.28, 4200, 1.4, 0.035, 'bandpass', 2600, 0.05)
    case 'cut': return hiss(0.36, 3100, 1.1, 0.075, 'bandpass', 2100, 0.05)
    case 'fold': hiss(0.2, 1300, 0.8, 0.09, 'bandpass', 420); return thud(140, 0.09, 0.1)
    case 'tape': return hiss(0.55, 2300, 0.9, 0.1, 'bandpass', 3400, 0.02)
    case 'slap': hiss(0.06, 1900, 0.6, 0.2, 'lowpass', 500); return thud(185, 0.08, 0.2)
    case 'tick': return hiss(0.018, 3200, 3, 0.13)
    case 'step': hiss(0.03, 2100, 2, 0.16); return thud(330, 0.06, 0.09)
    case 'clash': thud(118, 0.2, 0.28); return hiss(0.12, 480, 1, 0.18, 'lowpass', 160)
  }
}
