import { Vector3 as V } from 'three'
import { arena } from '../config/arenas'
import { AIM, BODY, INPUT, MOTION, GUNS, clamp, type Gun, type Settings } from '../config/tuning'
import { Fighter, cast, damage, scatter, type Hit } from './combat'
import { hasSight, clearAt } from './space'
import { Utility, segmentInSmoke } from './utility'
import type { Grenade } from '../config/utility'
import { Squad, observe, audible, type EventSound } from '../ai/squad'
import { SENSE, profiles, callsigns, type Difficulty } from '../config/bots'

export type Action = 'jump' | 'crouch' | 'reload' | 'aim' | 'fireL' | 'fireR' | Gun
export type Intent = { x: number; y: number; dx: number; dy: number; fire: boolean; actions: Action[] }
export function blank(): Intent {
  return { x: 0, y: 0, dx: 0, dy: 0, fire: false, actions: [] }
}
export type Shot = { who: Fighter; start: V; hit: Hit; amount: number; killed: boolean }
export function score() {
  return { kills: 0, shots: 0, hits: 0, damage: 0, heads: 0 }
}
export class Game {
  player = new Fighter(0, '你')
  targets: Fighter[] = []
  time = 0
  stats = score()
  crouch = false
  utility = new Utility()
  roster: Fighter[] = []
  onBlast = (_kind: Grenade, _pos: V) => {}
  onDamage = (_owner: Fighter, _victim: Fighter, _amount: number, _byFrag: boolean, _head: boolean) => {}
  onShot = (_s: Shot) => {}
  onReload = (_f: Fighter) => {}
  training = true
  squad: Squad | null = null
  difficulty: Difficulty = 'medium'
  count = 3
  finished = false
  endAt = 0
  contacts = new Map<number, { pos: V; seen: boolean; until: number }>()
  nextSound: number[] = []
  sampleAt = 0
  onSound = (_e: EventSound) => {}
  onEnd = (_win: boolean) => {}
  constructor(public settings: Settings) {
    this.train()
  }
  duel(difficulty: Difficulty, count: number, round = 1) {
    this.training = false
    this.difficulty = difficulty
    this.count = clamp(count, 1, 5)
    this.finished = false
    this.time = this.endAt = this.sampleAt = 0
    this.crouch = false
    this.contacts.clear()
    this.nextSound = []
    const p = this.player
    this.resetLook()
    p.spawn(...arena.player, 0)
    p.arm(['pistol', 'knife'])
    this.stats = score()
    this.targets = arena.bots.slice(0, this.count).map(([x, z], i) => {
      const b = new Fighter(i + 1, callsigns[i])
      b.spawn(x, z, Math.PI)
      b.arm([profiles(round, difficulty, i)])
      return b
    })
    this.squad = new Squad(this.targets, difficulty)
    this.roster = [p, ...this.targets]
    this.utility.reset()
  }
  sound(b: Fighter, type: 'run' | 'shot') {
    const e = { pos: b.pos.clone(), type, id: b.id }
    this.onSound(e)
    if (!b.id) this.squad?.hear(e)
    else if (audible(this.player.pos, e))
      this.contacts.set(b.id, { pos: e.pos, seen: false, until: this.time + SENSE.hearingMark })
  }
  separate() {
    const min = BODY.radius * 1.85
    for (let i = 0; i < this.targets.length; i++) {
      const a = this.targets[i]
      if (!a.alive) continue
      for (let j = -1; j < i; j++) {
        const b = j < 0 ? this.player : this.targets[j]
        if (!b.alive || Math.abs(a.pos.y - b.pos.y) > 1.4) continue
        const x = a.pos.x - b.pos.x,
          z = a.pos.z - b.pos.z,
          r = Math.hypot(x, z)
        if (r >= min || r < 0.0001) continue
        const n = ((min - r) * 0.5) / r
        for (const who of [a, b]) {
          const sign = who === a ? 1 : -1,
            px = who.pos.x,
            pz = who.pos.z
          who.pos.x += sign * n * x
          who.pos.z += sign * n * z
          if (!clearAt(who.pos, who.height)) {
            who.pos.x = px
            who.pos.z = pz
          }
        }
      }
    }
  }
  perception() {
    for (const b of [this.player, ...this.targets]) {
      if (!b.alive) {
        this.contacts.delete(b.id)
        continue
      }
      if (
        b.grounded &&
        !b.duck &&
        b.speed > BODY.speed * b.spec.speed * (BODY.walk + 0.025) &&
        !(this.nextSound[b.id] > this.time)
      ) {
        this.sound(b, 'run')
        this.nextSound[b.id] = this.time + SENSE.walkNoise
      }
      if (b !== this.player && !this.utility.blind[0] && observe(this.player, b, (a, v) => this.sees(a, v)))
        this.contacts.set(b.id, { pos: b.pos.clone(), seen: true, until: this.time + SENSE.sightMark })
    }
  }
  train() {
    this.training = true
    this.finished = false
    this.squad = null
    this.contacts.clear()
    this.endAt = this.sampleAt = 0
    this.nextSound = []
    this.time = 0
    this.stats = score()
    this.crouch = false
    const p = this.player
    this.resetLook()
    p.spawn(...arena.player, 0)
    p.arm([...GUNS])
    p.gun = 'rifle'
    this.targets = arena.targets.map(([x, z], i) => {
      const b = new Fighter(i + 1, `靶 ${i + 1}`)
      b.spawn(x, z, Math.PI, arena.targets[i][4] ?? 0)
      return b
    })
    this.roster = [p, ...this.targets]
    this.utility.reset(true)
  }
  sees(a: V, b: V) {
    return hasSight(a, b) && !segmentInSmoke(a, b, this.utility.clouds)
  }
  throwable(action: string) {
    const u = this.utility
    if (action === 'cancel') {
      u.cancel()
      return
    }
    if (action === 'cycle' && !u.aiming) {
      u.cycle()
      return
    }
    if (action === 'throw' && u.inventory.size && this.player.alive && !this.player.reload) {
      this.player.scope = 0
      u.aiming = true
    }
    if (action === 'release') u.release(this.player, this.training)
  }
  private grenadeEvents = {
    blast: (kind: Grenade, pos: V) => this.onBlast(kind, pos),
    damage: (owner: number, b: Fighter, n: number) => {
      const f = this.roster[owner]
      if (this.training && b === this.player) return
      const dealt = this.training ? n : Math.min(n, b.hp)
      if (!this.training) b.hp -= dealt
      if (f === this.player && b !== f) {
        this.stats.damage += dealt
        if (!b.alive) this.stats.kills++
      }
      this.onDamage(f, b, dealt, true, false)
    },
  }
  assist() {
    const p = this.player,
      s = this.settings
    if (!s.assist || this.utility.blind[0]) return 1
    const o = p.origin(),
      d = p.direction()
    let slow = 1
    if (s.assist) {
      const target = new V()
      for (const b of this.targets) {
        if (!b.alive) continue
        target.copy(b.pos)
        target.y += b.eye * 0.83
        const range = o.distanceTo(target),
          dot = d.dot(target.clone().sub(o)) / range
        if (dot > Math.cos(AIM.assistRadius + 0.28 / range) && this.sees(o, target)) {
          slow = AIM.slow
          break
        }
      }
    }
    return slow
  }
  shoot(f: Fighter, targets: Fighter[]) {
    if (f.gun === 'sniper' && f !== this.player) {
      f.scope = 1
      f.ads = 1
    }
    const d = scatter(f, new V()),
      o = f.origin()
    const reload = f.reload
    if (!f.fire()) {
      if (!reload && f.reload) this.onReload(f)
      return
    }
    const hit = cast(o, d, targets, f.gun === 'knife' ? AIM.knifeReach : AIM.range)
    const b = targets.find((t) => t.id === hit.id),
      amount = b ? damage(f.gun, b, hit.part, d) : 0
    if (f.gun !== 'knife') this.sound(f, 'shot')
    const dealt = b && !this.training ? Math.min(b.hp, amount) : amount
    if (b && !this.training) b.hp -= dealt
    const killed = !!b && !b.alive
    if (f === this.player) {
      this.stats.shots++
      if (b) {
        this.stats.hits++
        this.stats.damage += dealt
        if (hit.part === 'head') this.stats.heads++
        if (killed) this.stats.kills++
      }
    }
    this.onShot({ who: f, start: o, hit, amount: dealt, killed })
    if (b) this.onDamage(f, b, dealt, false, hit.part === 'head')
  }
  readonly previousEye = new V()
  private turnX = 0
  private turnY = 0
  turnRate = 0
  resetLook() {
    this.turnX = this.turnY = this.turnRate = 0
  }
  // Input is integrated once per displayed frame, even when a 120 Hz display outruns the 90 Hz physics clock.
  look(dt: number, input: Intent) {
    const p = this.player,
      s = this.settings
    if (!p.alive || !dt) {
      this.resetLook()
      return
    }
    if (input.dx || input.dy) {
      const gain = (s.hip + ((s.zoom * p.fov) / AIM.fov - s.hip) * p.ads) * this.assist()
      this.turnX += input.dx * gain
      this.turnY += input.dy * gain * s.vertical
      input.dx = input.dy = 0
    }
    const k = s.smooth > 0 ? 1 - Math.exp(-dt / (s.smooth * MOTION.maxSmoothing)) : 1
    const x = Math.abs(this.turnX) < 1e-5 ? this.turnX : this.turnX * k
    const y = Math.abs(this.turnY) < 1e-5 ? this.turnY : this.turnY * k
    this.turnX -= x
    this.turnY -= y
    p.yaw += x
    p.pitch = clamp(p.pitch - y, -INPUT.pitchLimit, INPUT.pitchLimit)
    this.turnRate += (Math.hypot(x, y) / dt - this.turnRate) * (1 - Math.exp(-dt * 16))
  }
  step(dt: number, input: Intent, frameLook = false) {
    if (this.finished) return
    this.time += dt
    if (!this.training && (!this.player.alive || !this.targets.some((b) => b.alive))) {
      if (!this.endAt) this.endAt = this.time + 0.92
      for (const b of [this.player, ...this.targets]) b.tick(dt)
      if (this.time > this.endAt) {
        this.finished = true
        this.onEnd(this.player.alive)
      }
      return
    }
    if (this.training)
      this.targets.forEach((b, i) => {
        const [x, , amp, freq] = arena.targets[i]
        b.pos.x = x + amp * Math.sin(this.time * freq)
      })
    const p = this.player,
      s = this.settings
    let jump = false,
      tap = false
    for (const act of input.actions) {
      switch (act) {
        case 'jump':
          jump = true
          this.crouch = false
          break
        case 'crouch':
          this.crouch = !this.crouch
          break
        case 'aim':
          p.aim()
          break
        case 'reload':
          if (p.load()) this.onReload(p)
          break
        case 'fireL':
        case 'fireR':
          tap = true
          break
        default:
          p.switchTo(act)
      }
    }
    input.actions.length = 0
    if (!frameLook) this.look(dt, input)
    const speed = BODY.speed * p.spec.speed * (this.crouch ? BODY.crouch : 1 - 0.35 * p.ads)
    const c = Math.cos(p.yaw),
      si = Math.sin(p.yaw)
    p.origin(this.previousEye)
    const ox = p.pos.x,
      oz = p.pos.z,
      fall = p.velocity.y,
      wasGrounded = p.grounded
    p.step(
      dt,
      (input.x * c + input.y * si) * speed,
      (input.x * si - input.y * c) * speed,
      jump,
      this.crouch,
      s.response,
    )
    const actual = p.grounded ? Math.min(1, Math.hypot(p.pos.x - ox, p.pos.z - oz) / (dt * BODY.speed)) : 0
    p.gait += (actual - p.gait) * (1 - Math.exp(-dt * MOTION.gait))
    if (!wasGrounded && p.grounded) p.landing = clamp(-fall / BODY.jump)
    p.landing *= Math.exp(-dt * MOTION.landingRate)
    p.tick(dt, this.training, !!(input.x || input.y))
    if (s.auto && !this.utility.blind[0]) {
      const o = p.origin(),
        hit = cast(o, p.direction(), this.targets, p.gun === 'knife' ? AIM.knifeReach : AIM.range)
      if (hit.id >= 0 && this.sees(o, hit.point)) {
        p.readyAim = p.aimId === hit.id ? p.readyAim + dt : dt
        p.aimId = hit.id
      } else p.readyAim = 0
    } else p.readyAim = 0
    if (!this.utility.aiming && (tap || input.fire || p.readyAim >= AIM.autoDelay)) this.shoot(p, this.targets)
    this.utility.step(dt, this.roster, this.grenadeEvents)
    if (!p.alive) return
    if (!this.squad) {
      if (this.time >= this.sampleAt) {
        this.sampleAt = this.time + SENSE.sample
        if (!p.duck && p.speed > BODY.speed * p.spec.speed * 0.49 && !(this.nextSound[0] > this.time)) {
          this.sound(p, 'run')
          this.nextSound[0] = this.time + SENSE.walkNoise
        }
      }
      return
    }
    if (this.time >= this.sampleAt) {
      this.sampleAt = this.time + SENSE.sample
      this.perception()
    }
    this.squad.update(dt, p, {
      visible: (a, b) => this.sees(a, b),
      fire: (b) => this.shoot(b, [p]),
      reload: (b) => this.onReload(b),
      blinded: (b) => this.utility.blind[b.id] > 0,
      utility: (b, point, level) => this.utility.opponent(b, point, level, this.time),
    })
    this.separate()
  }
}
