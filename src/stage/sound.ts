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
