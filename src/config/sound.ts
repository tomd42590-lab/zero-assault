import type { Gun } from './tuning'

// Mono source material; the device mixer resamples and pans it at playback.
export const MIX = {
  rate: 24000,
  voices: 18,
  master: 0.78,
  range: { step: 16, reload: 19, knife: 14, gun: 56, blast: 68 },
  streak: [1, 1.12246, 1.33484, 1.49831, 2],
} as const

// Attack cutoff, pitched body, body time, harbour echo time, tail, relative gain.
export const REPORTS: Record<
  Exclude<Gun, 'knife'>,
  {
    snap: number
    body: number
    punch: number
    echo: number
    length: number
    gain: number
  }
> = {
  pistol: { snap: 6000, body: 207, punch: 0.078, echo: 0.057, length: 0.29, gain: 0.65 },
  smg: { snap: 4400, body: 248, punch: 0.06, echo: 0.043, length: 0.19, gain: 0.54 },
  rifle: { snap: 5200, body: 154, punch: 0.112, echo: 0.089, length: 0.42, gain: 0.79 },
  sniper: { snap: 7000, body: 116, punch: 0.197, echo: 0.137, length: 0.79, gain: 0.96 },
}
