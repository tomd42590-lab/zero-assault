import type { Vector3 } from 'three'
import type { Fighter } from '../core/combat'
import { specs, type Gun, type Settings } from '../config/tuning'
import { MIX, REPORTS } from '../config/sound'

type Blast = 'frag' | 'flash' | 'smoke'
type Cue = Gun | Blast | 'step' | 'reload' | 'hit' | 'head' | 'streak' | 'heart' | 'win' | 'loss'
const rate = MIX.rate,
  tau = 2 * Math.PI

// Layer short, band-limited noise envelopes and pitch sweeps directly into a
// reusable mono buffer. No oscillators, filter graph or timers per sound layer.
function synth(ctx: AudioContext, key: Cue): AudioBuffer {
  let seed = 137
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1
  const gun = key in REPORTS ? REPORTS[key as keyof typeof REPORTS] : undefined
  const duration =
    gun?.length ??
    (
      {
        knife: 0.28,
        step: 0.17,
        reload: 2,
        hit: 0.119,
        head: 0.26,
        streak: 0.37,
        heart: 0.38,
        frag: 1.25,
        flash: 0.98,
        smoke: 1.54,
        win: 0.96,
        loss: 0.86,
      } as Partial<Record<Cue, number>>
    )[key]!
  const buffer = ctx.createBuffer(1, Math.ceil(rate * duration), rate)
  const data = buffer.getChannelData(0)
  // Successive one-pole lowpasses form a shaped band with a fast transient.
  function layer(at: number, length: number, gain: number, hz: number, end: number, air = false, attack = 0.001) {
    const start = Math.floor(at * rate),
      n = Math.min(Math.ceil(length * rate), data.length - start)
    const fall = Math.exp(-5 / n),
      a = 1 - Math.exp((-tau * hz) / rate),
      b = 1 - Math.exp((-tau * end) / rate)
    let phase = 0,
      fast = 0,
      slow = 0,
      level = gain
    for (let i = 0; i < n; i++) {
      let sample: number
      if (air) {
        fast += a * (noise() - fast)
        slow += b * (fast - slow)
        sample = fast - slow
      } else {
        phase += (tau * (hz + ((end - hz) * i) / n)) / rate
        sample = Math.sin(phase)
      }
      data[start + i] += level * sample * Math.min(1, i / (attack * rate), (n - i) / 55)
      level *= fall
    }
  }
  const hiss = (at: number, len: number, amp: number, hi: number, lo: number, attack?: number) =>
    layer(at, len, amp, hi, lo, true, attack)
  const note = (t: number, f: number, amp: number, d = 0.29) => {
    layer(t, d, amp, f, f, false, 0.005)
    layer(t, d * 0.65, amp * 0.24, f * 2.01, f * 2.01)
  }
  const latch = (t: number, f: number, amp: number) => {
    hiss(t, 0.06, amp, 5600, 650)
    layer(t, 0.069, amp * 0.24, f, f * 0.77)
    hiss(t + 0.027, 0.045, amp * 0.54, 2900, 340)
  }
  if (gun) {
    const { snap, body, punch, echo, length } = gun
    hiss(0, 0.044, 1.38, snap, 460)
    layer(0.002, punch, 0.82, body * 1.48, body * 0.23)
    hiss(0.002, punch * 1.71, 1.65, 1350, 78)
    hiss(0.012, length, 0.72, 740, 50)
    latch(punch * 0.55, body * 5, 0.34)
    hiss(echo, length - echo, 0.55, 1800, 167)
    hiss(echo * 1.63, length - echo * 1.63, 0.32, 1300, 105)
  } else
    switch (key) {
      case 'knife':
        hiss(0, 0.22, 1.4, 1260, 182, 0.058)
        hiss(0.047, 0.18, 0.54, 5200, 960, 0.027)
        layer(0.077, 0.177, 0.14, 1300, 390)
        break
      case 'step':
        layer(0, 0.116, 0.54, 148, 63)
        hiss(0, 0.108, 1.4, 980, 78)
        hiss(0.025, 0.114, 0.41, 2840, 560, 0.006)
        hiss(0.068, 0.098, 0.36, 1260, 200)
        break
      case 'reload':
        latch(0.018, 1010, 0.73)
        hiss(0.19, 0.51, 0.46, 2100, 430, 0.057)
        latch(0.51, 574, 0.68)
        hiss(0.94, 0.44, 0.62, 1450, 170, 0.076)
        latch(1.33, 796, 1)
        latch(1.57, 1320, 0.74)
        layer(1.36, 0.182, 0.38, 190, 110)
        hiss(1.64, 0.24, 0.37, 2500, 340)
        break
      case 'frag':
        hiss(0, 0.147, 1.32, 5800, 187)
        layer(0, 0.61, 0.93, 155, 36)
        hiss(0.008, 1.21, 1.82, 880, 49)
        hiss(0.117, 0.74, 0.72, 1730, 160)
        for (let i = 0; i < 9; i++)
          latch(0.19 + i * 0.069 + noise() * 0.028, 1150 + noise() * 550, 0.22 - i * 0.017)
        break
      case 'flash':
        hiss(0, 0.18, 1.12, 7100, 480)
        layer(0, 0.114, 0.59, 338, 109)
        layer(0.02, 0.92, 0.115, 2270, 2130, false, 0.048)
        hiss(0.078, 0.85, 0.23, 3800, 630)
        break
      case 'smoke':
        latch(0, 724, 0.91)
        layer(0.077, 0.27, 0.39, 187, 63)
        hiss(0.085, 1.45, 0.82, 4200, 520, 0.097)
        hiss(0.294, 1.23, 0.44, 1520, 280, 0.15)
        break
      case 'head':
      case 'hit':
        hiss(0, 0.064, 0.82, 6000, 960)
        layer(0.003, 0.09, 0.52, 863, 198)
        if (key === 'head') {
          note(0.009, 1420, 0.41, 0.21)
          note(0.047, 2096, 0.28, 0.2)
        }
        break
      case 'streak':
        note(0, 494, 0.46)
        note(0.073, 740, 0.34)
        break
      case 'heart':
        layer(0, 0.197, 0.54, 108, 49, false, 0.015)
        layer(0.159, 0.178, 0.38, 133, 69, false, 0.008)
        hiss(0.01, 0.24, 0.54, 350, 58)
        break
      case 'win':
      case 'loss': {
        const notes = key === 'win' ? [392, 494, 587, 784] : [392, 330, 294, 220]
        notes.forEach((f, i) => note(i * 0.124, f, 0.39, 0.49))
        note(0.367, notes[3] * 0.5, 0.24, 0.47)
        break
      }
    }
  // Soft saturation also rounds off transients on small phone speakers.
  for (let i = 0; i < data.length; i++) data[i] /= 0.8 + Math.abs(data[i])
  return buffer
}

interface Voice {
  gain: GainNode
  filter: BiquadFilterNode
  pan?: StereoPannerNode
  legacy?: PannerNode
  source?: AudioBufferSourceNode
  score: number
  started: number
}

function silence(voice: Voice) {
  const src = voice.source
  if (!src) return
  voice.source = undefined
  src.onended = null
  try {
    src.stop()
  } catch {
    /* already ended */
  }
  src.disconnect()
}

export class Sound {
  private readonly buffers = new Map<Cue, AudioBuffer>()
  private readonly voices: Voice[] = []
  private ctx?: AudioContext
  private master?: GainNode
  private bus?: AudioNode
  private enabled = false
  private volume = 0
  private foot = 1
  private readonly settings: Settings
  private readonly player: Fighter

  constructor(settings: Settings, player: Fighter) {
    this.settings = settings
    this.player = player
  }

  /** Call synchronously in the start/resume gesture, never in an animation frame. */
  unlock(): void {
    if (typeof window === 'undefined') return
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const Audio =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Audio) return
        const ctx = new Audio()
        this.voices.length = 0
        this.buffers.clear()
        const master = ctx.createGain()
        master.connect(ctx.destination)
        // Limit coincident gunshots before the user fader, not after it.
        const limiter = ctx.createDynamicsCompressor?.()
        if (limiter) {
          limiter.threshold.value = -8
          limiter.knee.value = 6
          limiter.ratio.value = 8
          limiter.attack.value = 0.002
          limiter.release.value = 0.09
          limiter.connect(master)
        }
        this.ctx = ctx
        this.master = master
        this.bus = limiter || master
      }
      const ctx = this.ctx
      const prime = !this.enabled || ctx.state !== 'running'
      this.enabled = true
      this.refresh()
      if (!prime) return
      // A silent one-frame source is needed on older WebKit. No asynchronous
      // gap between the gesture, resume request and first source.start().
      void ctx.resume?.()?.catch(() => {})
      const pulse = ctx.createBufferSource()
      pulse.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
      pulse.connect(this.master!)
      pulse.onended = () => pulse.disconnect()
      pulse.start(0)
    } catch {
      this.enabled = false
    }
  }

  pause(): void {
    this.enabled = false
    for (const v of this.voices) silence(v)
    try {
      void this.ctx?.suspend?.()?.catch(() => {})
    } catch {
      /* interrupted WebKit */
    }
  }

  refresh(): void {
    this.volume = Math.max(0, Math.min(1, this.settings.volume || 0))
    if (!this.master || !this.ctx) return
    const fader = this.master.gain
    fader.cancelScheduledValues(this.ctx.currentTime)
    if (this.volume === 0) fader.value = 0
    else fader.setTargetAtTime(this.volume * MIX.master, this.ctx.currentTime, 0.008)
  }

  // Reuse every node except the Web Audio one-shot source itself. At the cap,
  // prefer nearby sounds and feedback over distant tails and quiet footsteps.
  private channel(ctx: AudioContext, score: number) {
    let voice = this.voices.find((v) => !v.source)
    if (!voice && this.voices.length < MIX.voices) {
      const gain = ctx.createGain(),
        filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.Q.value = -0.5
      gain.connect(filter)
      const pan = ctx.createStereoPanner?.()
      const legacy = pan ? undefined : ctx.createPanner?.()
      if (legacy) {
        legacy.panningModel = 'equalpower'
        legacy.rolloffFactor = 0
      }
      const panner = pan || legacy
      if (panner) {
        filter.connect(panner)
        panner.connect(this.bus!)
      } else filter.connect(this.bus!)
      voice = { gain, filter, pan, legacy, score, started: 0 }
      this.voices.push(voice)
    }
    if (!voice) {
      let min = Infinity
      for (const v of this.voices) {
        const value = v.score / (1 + 7 * (ctx.currentTime - v.started))
        if (value < min) {
          min = value
          voice = v
        }
      }
      if (!voice || min > score) return
      silence(voice)
    }
    voice.started = ctx.currentTime
    voice.score = score
    return voice
  }

  private play(key: Cue, gain: number, speed = 1, pos?: Vector3, range = 1) {
    const ctx = this.ctx
    if (!this.enabled || !this.volume || !ctx || ctx.state === 'closed') return
    let pan = 0,
      cutoff = 10900
    if (pos) {
      const { pos: ear, yaw } = this.player
      const x = pos.x - ear.x,
        z = pos.z - ear.z
      const distance = Math.hypot(x, pos.y - ear.y, z)
      if (distance >= range) return
      const d = distance / range,
        horizontal = Math.max(0.4, Math.hypot(x, z))
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw)
      // Forward is (sin yaw, -cos yaw), so right is (cos yaw, sin yaw).
      pan = (0.94 * (x * cos + z * sin)) / horizontal
      const rear = Math.max(0, (z * cos - x * sin) / horizontal)
      gain *= ((1 - d * d) / (1 + 3.4 * d)) * (1 - 0.11 * rear)
      cutoff *= (1 - 0.65 * rear) * (1 - 0.71 * d)
    }
    try {
      const v = this.channel(ctx, gain * (pos ? 1 : 2))
      if (!v) return
      let buffer = this.buffers.get(key)
      if (!buffer) {
        buffer = synth(ctx, key)
        this.buffers.set(key, buffer)
      }
      const src = ctx.createBufferSource()
      src.buffer = buffer
      src.playbackRate.value = speed
      v.gain.gain.value = gain
      v.filter.frequency.value = cutoff
      if (v.pan) v.pan.pan.value = pan
      else v.legacy?.setPosition(pan, 0, -Math.sqrt(1 - pan * pan))
      src.connect(v.gain)
      src.onended = () => {
        src.disconnect()
        if (v.source === src) v.source = undefined
      }
      src.start()
      v.source = src
    } catch {
      /* Optional audio must not interrupt the simulation. */
    }
  }

  shot(f: Fighter): void {
    const g = f.gun,
      knife = g === 'knife'
    this.play(
      g,
      knife ? 0.52 : REPORTS[g].gain,
      0.97 + Math.random() * 0.06,
      f === this.player ? undefined : f.pos,
      knife ? MIX.range.knife : MIX.range.gun,
    )
  }

  step(pos: Vector3): void {
    this.foot *= -1
    this.play(
      'step',
      pos === this.player.pos ? 0.26 : 0.49,
      1 + this.foot * 0.053 + Math.random() * 0.052,
      pos,
      MIX.range.step,
    )
  }

  reload(f: Fighter): void {
    const seconds = specs[f.gun].reload
    if (seconds > 0)
      this.play('reload', 0.45, 2 / seconds, f === this.player ? undefined : f.pos, MIX.range.reload)
  }

  hit(head: boolean): void {
    this.play(head ? 'head' : 'hit', 0.44)
  }
  blast(type: Blast, pos: Vector3): void {
    this.play(type, type === 'smoke' ? 0.58 : 0.94, 1, pos, MIX.range.blast)
  }
  streak(count: number): void {
    this.play('streak', 0.57, MIX.streak[Math.max(0, Math.min(4, Math.floor(count) - 1))])
  }
  heartbeat(): void {
    this.play('heart', 0.48)
  }
  result(win: boolean): void {
    this.play(win ? 'win' : 'loss', 0.61)
  }
}
