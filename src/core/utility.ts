import { Vector3 as V } from 'three'
import { GEAR, THROW as T, TYPES, type Grenade } from '../config/utility'
import { clamp } from '../config/tuning'
import type { Difficulty } from '../config/bots'
import { dir, hasSight, wallRay } from './space'
import type { Fighter } from './combat'

export class Canister {
  pos = new V()
  velocity = new V()
  age = 0
  kind: Grenade = 'frag'
  owner = 0
  rest = false
  launch(f: Fighter, kind: Grenade, target?: V) {
    this.pos.copy(f.origin())
    this.age = 0
    this.kind = kind
    this.owner = f.id
    this.rest = false
    if (target) {
      this.velocity.subVectors(target, this.pos)
      const t = clamp(Math.hypot(this.velocity.x, this.velocity.z) / T.speed, 0.6, 1.4)
      this.velocity.divideScalar(t)
      this.velocity.y += (T.gravity * t) / 2
    } else {
      // Launch from the throwing hand. The offset stays inside the collision radius,
      // and makes the parabolic preview readable from a first-person camera.
      this.pos.x += 0.21 * Math.cos(f.yaw)
      this.pos.z += 0.21 * Math.sin(f.yaw)
      this.pos.y -= 0.23
      f.direction(this.velocity).multiplyScalar(T.speed)
      this.velocity.y += T.boost
    }
  }
}
export type Cloud = { pos: V; radius: number; life: number }
const normal = new V(),
  vector = new V(),
  ray = new V(),
  apex = new V()
// Same fixed increments, surface normals and fuse for preview and release. No pass-through on a fast step.
export function fly(g: Canister, dt: number) {
  g.age += dt
  if (g.rest) return
  const v = g.velocity
  v.y -= T.gravity * dt
  const speed = v.length(),
    step = speed * dt
  if (!speed) return
  ray.copy(v).divideScalar(speed)
  const distance = wallRay(g.pos, ray, step + T.radius, normal)
  if (distance >= step + T.radius) {
    g.pos.addScaledVector(ray, step)
    return
  }
  g.pos.addScaledVector(ray, Math.max(0, distance - T.radius)).addScaledVector(normal, 0.009)
  const impact = v.dot(normal)
  v.addScaledVector(normal, -impact)
    .multiplyScalar(T.friction)
    .addScaledVector(normal, -impact * T.bounce)
  if (normal.y > 0.8 && v.lengthSq() < 0.52) {
    g.rest = true
    v.setScalar(0)
  }
}
export function segmentInSmoke(a: V, b: V, clouds: readonly Cloud[]) {
  vector.subVectors(b, a)
  const length = vector.lengthSq()
  for (const c of clouds) {
    const t = length ? clamp(apex.subVectors(c.pos, a).dot(vector) / length) : 0
    if (apex.copy(a).addScaledVector(vector, t).distanceToSquared(c.pos) < c.radius * c.radius) return true
  }
  return false
}
export function fragDamage(center: V, body: Fighter) {
  const target = body.pos.clone()
  target.y += Math.min(body.eye, Math.max(0.1, center.y - target.y))
  const distance = target.distanceTo(center)
  if (distance >= T.fragRange || !hasSight(center, target)) return 0
  return Math.round(T.damage * (1 - distance / T.fragRange))
}
export function exposure(center: V, body: Fighter) {
  const eye = body.origin(),
    d = vector.subVectors(center, eye),
    dist = d.length()
  if (dist >= T.flashRange || !hasSight(center, eye)) return 0
  const facing = dir(body.yaw, body.pitch, ray).dot(d.normalize())
  return T.blind * clamp(1 - (dist - 3) / (T.flashRange - 3)) * (0.2 + 0.8 * clamp((facing + 0.45) / 1.2))
}
export interface UtilityEvents {
  blast: (kind: Grenade, pos: V) => void
  damage: (owner: number, victim: Fighter, amount: number) => void
}
export class Utility {
  flying: Canister[] = []
  clouds: Cloud[] = []
  preview: V[] = []
  aiming = false
  selected: Grenade = 'frag'
  inventory = new Set<Grenade>()
  readonly blind = new Float32Array(9)
  private next = new Float32Array(6)
  private spent = new Uint8Array(6)
  private free = Array.from({ length: T.max }, () => new Canister())
  private ghost = new Canister()
  private points = Array.from({ length: 96 }, () => new V())
  private fogPool = Array.from({ length: T.max }, () => ({ pos: new V(), life: 0, radius: 0 }))
  private lag = 0
  reset(training = false) {
    this.free.push(...this.flying)
    this.fogPool.push(...this.clouds)
    this.flying.length = this.clouds.length = 0
    this.cancel()
    this.inventory.clear()
    this.blind.fill(0)
    this.spent.fill(0)
    this.next.fill(0)
    this.lag = 0
    if (training) for (const type of TYPES) this.inventory.add(type)
    this.selected = 'frag'
  }
  cycle() {
    const i = TYPES.indexOf(this.selected)
    for (let n = 1; n <= TYPES.length; n++) {
      const k = TYPES[(i + n) % TYPES.length]
      if (this.inventory.has(k)) {
        this.selected = k
        return
      }
    }
  }
  cancel() {
    this.aiming = false
    this.preview.length = 0
  }
  plan(f: Fighter) {
    if (!this.aiming || !f.alive) {
      this.cancel()
      return
    }
    const g = this.ghost
    g.launch(f, this.selected)
    this.preview.length = 0
    this.preview.push(this.points[0].copy(g.pos))
    for (let n = 1; g.age < GEAR[g.kind].fuse - 1e-8 && n <= 180; n++) {
      fly(g, T.step)
      if (n % 2 === 0 || g.rest || g.age + 1e-8 >= GEAR[g.kind].fuse)
        this.preview.push(this.points[this.preview.length].copy(g.pos))
      if (g.rest) break
    }
  }
  release(f: Fighter, training = false) {
    if (!this.aiming) return false
    this.cancel()
    if (!f.alive || !this.inventory.has(this.selected)) return false
    const ok = this.toss(f, this.selected)
    if (ok && !training) {
      this.inventory.delete(this.selected)
      this.cycle()
    }
    return ok
  }
  toss(f: Fighter, kind: Grenade, target?: V) {
    const g = this.free.pop()
    if (!g) return false
    g.launch(f, kind, target)
    this.flying.push(g)
    return true
  }
  opponent(f: Fighter, point: V, level: Difficulty, now: number) {
    if (level === 'easy' || this.spent[f.id] || now < this.next[f.id]) return
    this.next[f.id] = now + T.aiCooldown
    const range = point.distanceTo(f.pos)
    if (range < 7 || range > T.aiRange) return
    if (level === 'medium' && Math.random() > T.aiChance) return
    const type = level === 'medium' ? 'frag' : f.id % 2 ? 'flash' : 'smoke'
    const dest = type === 'smoke' ? f.pos.clone().lerp(point, 0.6) : point
    if (this.toss(f, type, dest)) this.spent[f.id] = 1
  }
  detonate(g: Canister, actors: Fighter[], events: UtilityEvents) {
    events.blast(g.kind, g.pos)
    if (g.kind === 'smoke') {
      const fog = this.fogPool.pop() ?? this.clouds.shift()!
      fog.pos.copy(g.pos)
      fog.pos.y += 1.15
      fog.radius = 0.1
      fog.life = T.smokeTime
      this.clouds.push(fog)
      return
    }
    for (const b of actors) {
      if (!b.alive) continue
      if (g.kind === 'frag') {
        const n = fragDamage(g.pos, b)
        if (n > 0) events.damage(g.owner, b, n)
      } else if (!segmentInSmoke(g.pos, b.origin(), this.clouds))
        this.blind[b.id] = Math.max(this.blind[b.id], exposure(g.pos, b))
    }
  }
  step(dt: number, actors: Fighter[], events: UtilityEvents) {
    for (let i = 0; i < this.blind.length; i++) this.blind[i] = Math.max(0, this.blind[i] - dt)
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i]
      c.life -= dt
      if (c.life <= 1e-6) {
        this.fogPool.push(c)
        this.clouds.splice(i, 1)
        continue
      }
      c.radius = T.smokeRadius * Math.min(clamp((T.smokeTime - c.life) / T.grow), clamp(c.life / T.fade))
    }
    this.lag += dt
    while (this.lag + 1e-8 >= T.step) {
      this.lag -= T.step
      for (let i = this.flying.length - 1; i >= 0; i--) {
        const g = this.flying[i]
        fly(g, T.step)
        if (g.age + 1e-8 >= GEAR[g.kind].fuse) {
          this.detonate(g, actors, events)
          this.flying.splice(i, 1)
          this.free.push(g)
        }
      }
    }
  }
}
