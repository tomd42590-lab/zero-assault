import { Vector3 as V } from 'three'
import { Fighter } from '../core/combat'
import { angle, bearing, dir, hasSight } from '../core/space'
import { BODY, RAD, clamp } from '../config/tuning'
import { BRAINS, circuits, SENSE as S, type Difficulty } from '../config/bots'
import { PORT } from '../config/port'
import { cover, route } from './nav'

export type State = '巡逻' | '搜索' | '交战' | '掩护' | '换弹' | '撤退'
export type EventSound = { pos: V; type: 'shot' | 'run'; id: number }
export type Vision = (eye: V, target: V) => boolean
export type Observation = { feet: V; eye: V; chest: V; canHead: boolean; canChest: boolean }
export function observe(a: Fighter, b: Fighter, los: Vision = hasSight): Observation | null {
  if (!a.alive || !b.alive) return null
  const o = a.origin(),
    eye = b.origin(),
    delta = eye.clone().sub(o),
    range = delta.length()
  if (range > S.range || dir(a.yaw, a.pitch).dot(delta) < Math.cos(S.fov * 0.5 * RAD) * range) return null
  const chest = b.pos.clone().lerp(eye, 0.72),
    canHead = los(o, eye),
    canChest = los(o, chest)
  if (!canHead && !canChest) return null
  return { feet: b.pos.clone(), eye, chest, canHead, canChest }
}
export function audible(listener: V, sound: EventSound) {
  return listener.distanceToSquared(sound.pos) <= S[sound.type] ** 2
}
export interface SquadActions {
  visible: Vision
  fire: (b: Fighter) => void
  reload: (b: Fighter) => void
  utility?: (b: Fighter, point: V, difficulty: Difficulty) => void
  blinded?: (b: Fighter) => boolean
}
const point = (p: number[]) => new V(p[0], 0, p[1])
const home = new V(PORT.player[0], 0, PORT.player[1])
// Only this sensor boundary receives a rival actor. Each decision below consumes snapshots,
// audio events and reports, never a live reference to an occluded player.
export class Squad {
  bots: Brain[]
  timer = 0
  time = 0
  lastReport = -10
  constructor(
    actors: Fighter[],
    public difficulty: Difficulty,
  ) {
    this.bots = actors.map((b, i) => new Brain(b, i, difficulty))
    // Build the shared graph and opening routes during deployment, not on the first combat tick.
    this.bots.forEach((brain, i) => brain.goto(point(circuits[i][0])))
  }
  hear(noise: EventSound) {
    if (noise.id !== 0) return
    for (const b of this.bots) if (b.body.alive && audible(b.body.pos, noise)) b.alert(noise.pos, this.time)
  }
  update(dt: number, player: Fighter, actions: SquadActions) {
    this.time += dt
    this.timer -= dt
    if (this.timer <= 0) {
      this.timer += S.sample
      for (const b of this.bots) {
        if (!b.body.alive) continue
        const seen = actions.blinded?.(b.body) ? null : observe(b.body, player, actions.visible)
        b.sense(seen, this.time)
        if (seen && b.cfg.share && this.time - this.lastReport > S.report) {
          this.lastReport = this.time
          for (const mate of this.bots) if (mate !== b && mate.body.alive) mate.alert(seen.feet, this.time)
        }
      }
    }
    let firing = this.bots.reduce((n, b) => n + Number(b.body.alive && b.firingUntil > this.time), 0)
    for (const b of this.bots) {
      const shooting = b.firingUntil > this.time
      b.update(dt, this.time, actions, shooting || firing < b.cfg.cap)
      if (!shooting && b.firingUntil > this.time) firing++
    }
  }
}
export class Brain {
  state: State = '巡逻'
  cfg
  path: V[] = []
  lastKnown: V | null = null
  seen: Observation | null = null
  lastInfo = -99
  firstSight = -1
  circuitIndex = 0
  direction = 1
  destination: V | null = null
  stuck = 0
  replans = 0
  anchor = new V()
  scan = 0
  lookUntil = 0
  nextBurst = 0
  rounds = 0
  firingUntil = 0
  coverUntil = 0
  seekCover = 0
  reloadAt = 0
  nextIntel = 0
  aimOffset = new V()
  aimHead = false
  aimPoint = new V()
  lastDamage = 0
  constructor(
    public body: Fighter,
    public index: number,
    public difficulty: Difficulty,
  ) {
    this.cfg = BRAINS[difficulty]
    this.anchor.copy(body.pos)
    this.scan = body.yaw
  }
  sense(seen: Observation | null, now: number) {
    if (seen) {
      this.lastKnown = seen.feet.clone()
      this.lastInfo = now
      if (!this.seen) {
        this.firstSight = now
        this.rounds = 0
        this.nextBurst = now + this.cfg.delay
        this.chooseAim()
      }
    } else if (this.seen) {
      this.firstSight = -1
      if (now >= this.coverUntil) {
        this.destination = null
        this.path = []
      }
      this.nextIntel = now
      this.lookUntil = 0
    }
    this.seen = seen
  }
  alert(pos: V, now: number) {
    if (this.seen || now < this.nextIntel || this.coverUntil > now) return
    this.lastKnown = pos.clone()
    this.lastInfo = now
    this.nextIntel = now + 0.38
    this.lookUntil = 0
    if (!this.destination || this.destination.distanceToSquared(pos) > 4) this.destination = null
  }
  chooseAim() {
    this.aimHead = Math.random() < this.cfg.head
    const a = Math.random() * Math.PI * 2,
      r = Math.sqrt(Math.random()) * this.cfg.aimError * RAD
    this.aimOffset.set(Math.cos(a) * r, Math.sin(a) * r, 0)
  }
  goto(end: V) {
    this.destination = end.clone()
    this.path = route(this.body.pos, end)
    this.stuck = 0
    this.anchor.copy(this.body.pos)
  }
  face(yaw: number, pitch: number, dt: number) {
    const limit = this.cfg.turn * dt,
      b = this.body
    b.yaw += clamp(angle(yaw - b.yaw), -limit, limit)
    b.pitch += clamp(pitch - b.pitch, -limit, limit)
  }
  follow(dt: number, now: number, face = true) {
    const b = this.body
    while (this.path.length && this.path[0].distanceToSquared(b.pos) < S.snap ** 2) this.path.shift()
    const next = this.path[0]
    if (!next) {
      b.step(dt, 0, 0)
      return false
    }
    const a = bearing(b.pos, next),
      s = BODY.speed * b.spec.speed * this.cfg.pace
    if (face) {
      const peek = this.cfg.flank && this.lastKnown && this.lastKnown.distanceTo(b.pos) < S.preAim
      this.face(peek ? bearing(b.pos, this.lastKnown!) : a, peek ? 0 : -0.045, dt)
    }
    b.step(dt, Math.sin(a) * s, -Math.cos(a) * s)
    if (this.anchor.distanceToSquared(b.pos) > S.stuckRadius ** 2) {
      this.stuck = 0
      this.anchor.copy(b.pos)
    } else this.stuck += dt
    if (this.stuck >= S.stuck && this.destination) {
      this.replans++
      this.goto(this.destination)
      if (this.replans % 2 === 0) {
        this.path = []
        this.destination = null
        this.circuitIndex = (this.circuitIndex + 1) % circuits[this.index].length
        this.coverUntil = now
      }
    }
    return true
  }
  shelter(now: number, threat: V) {
    const dest = cover(this.body.pos, threat)
    this.seekCover = now + 3
    if (!dest) return false
    this.coverUntil = now + clamp(this.body.pos.distanceTo(dest) / 3 + 0.55, 0.75, 3.25)
    this.goto(dest)
    return true
  }
  search(dt: number, now: number) {
    const b = this.body,
      known = this.lastKnown
    if (known && now - this.lastInfo < S.contact) {
      this.state = '搜索'
      if (!this.destination) {
        const dest = known.clone()
        if (this.cfg.flank && this.index % 2 && b.pos.distanceTo(known) > 6) dest.x += this.index === 1 ? -5 : 5
        this.goto(dest)
      }
      if (this.follow(dt, now)) return
      if (!this.lookUntil) {
        this.lookUntil = now + S.search
        this.scan = b.yaw
      }
      this.face(this.scan + Math.sin(now * 3) * 1.5, 0, dt)
      if (now > this.lookUntil) this.lastKnown = this.destination = null
      return
    }
    if (known) {
      this.destination = this.lastKnown = null
      this.path = []
    }
    this.state = '巡逻'
    const loop = circuits[this.index]
    if (!this.destination) this.goto(point(loop[this.circuitIndex]))
    if (!this.follow(dt, now)) {
      if (this.circuitIndex === loop.length - 1 || (this.circuitIndex === 0 && this.direction < 0)) {
        this.direction *= -1
        this.face(bearing(b.pos, home), 0, dt)
      }
      this.circuitIndex = clamp(this.circuitIndex + this.direction, 0, loop.length - 1)
      this.destination = null
    }
  }
  update(dt: number, now: number, actions: SquadActions, mayFire: boolean) {
    const b = this.body
    b.tick(dt)
    if (!b.alive) return
    if (actions.blinded?.(b)) {
      this.state = '撤退'
      b.step(dt, 0, 0)
      this.sense(null, now)
      return
    }
    const seen = this.seen,
      o = b.origin()
    if (!b.mag.clip && !b.reload && b.load()) {
      actions.reload(b)
      if (this.lastKnown && Math.random() < this.cfg.cover) this.shelter(now, this.lastKnown)
    }
    if (b.reload) {
      this.state = '换弹'
      if (now < this.coverUntil) this.follow(dt, now)
      else b.step(dt, 0, 0)
      return
    }
    if (now < this.coverUntil) {
      this.state = b.hp <= S.lowHp ? '撤退' : '掩护'
      this.follow(dt, now)
      return
    }
    if (this.coverUntil) {
      this.destination = null
      this.path = []
      this.coverUntil = 0
    }
    if (!seen) {
      this.search(dt, now)
      return
    }
    this.state = '交战'
    const target = seen.canHead && (this.aimHead || !seen.canChest) ? seen.eye : seen.chest
    const aim = this.aimPoint.copy(target).sub(o),
      yaw = bearing(o, target) + this.aimOffset.x - b.kickX * this.cfg.compensate,
      pitch = Math.atan2(aim.y, Math.hypot(aim.x, aim.z)) + this.aimOffset.y - b.kickY * this.cfg.compensate
    this.face(yaw, pitch, dt)
    b.step(dt, 0, 0)
    if (now - this.firstSight < this.cfg.delay || now < this.nextBurst) return
    if (b.hp <= S.lowHp && now >= this.seekCover && this.shelter(now, seen.feet)) return
    if (Math.abs(angle(b.yaw - yaw)) > 0.07 || Math.abs(b.pitch - pitch) > 0.07 || !actions.visible(o, target))
      return
    if (this.difficulty !== 'easy') actions.utility?.(b, seen.feet, this.difficulty)
    if (!mayFire || b.cooldown > 0) return
    actions.fire(b)
    this.firingUntil = now + S.fireWindow
    this.rounds++
    if (this.rounds >= this.cfg.burst) {
      this.rounds = 0
      this.nextBurst = now + this.cfg.rest
      this.chooseAim()
      if (now >= this.seekCover && Math.random() < this.cfg.cover) this.shelter(now, seen.feet)
    }
  }
}
