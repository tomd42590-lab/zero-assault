import { Vector3 as V } from 'three'
import { AIM, BODY, GUNS, MOTION, RAD, clamp, specs, type Gun } from '../config/tuning'
const ease = (x: number) => x * x * (3 - 2 * x)
import { Motion, dir, rayBox, wallRay } from './space'

export type Part = 'head' | 'torso' | 'limb'
export type Hit = { id: number; part: Part; distance: number; point: V; normal: V }
export interface Ammo {
  clip: number
  reserve: number
}
export class Fighter extends Motion {
  hp = BODY.hp
  yaw = 0
  pitch = 0
  armor = false
  helmet = false
  deadTime = 0
  gun: Gun = 'pistol'
  owned: Gun[] = []
  ammo = {} as Record<Gun, Ammo>
  scope = 0
  ads = 0
  equip = 0
  reload = 0
  lastShot = 99
  cooldown = 0
  burst = 0
  sinceMove = 99
  kickX = 0
  kickY = 0
  readyAim = 0
  aimId = -1
  stride = 0
  constructor(
    public id: number,
    public name: string,
  ) {
    super()
    this.arm(['pistol', 'knife'])
  }
  get alive() {
    return this.hp > 0
  }
  get spec() {
    return specs[this.gun]
  }
  get mag() {
    return this.ammo[this.gun]
  }
  zoomBlend = 0
  gait = 0
  landing = 0
  get fov() {
    const scopeFov =
      this.gun === 'sniper' ? AIM.zoom[0] + (AIM.zoom[1] - AIM.zoom[0]) * ease(this.zoomBlend) : AIM.aimFov
    return AIM.fov + (scopeFov - AIM.fov) * ease(this.ads)
  }
  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.z)
  }
  origin(v = new V()) {
    return v.copy(this.pos).setY(this.pos.y + this.eye)
  }
  direction(out = new V()) {
    return dir(this.yaw + this.kickX, this.pitch + this.kickY, out)
  }
  spawn(x: number, z: number, yaw: number, y = 0) {
    this.reset(x, z, y)
    this.hp = BODY.hp
    this.zoomBlend = this.gait = this.landing = 0
    this.deadTime = 0
    this.yaw = yaw
    this.pitch = 0
    this.burst =
      this.scope =
      this.ads =
      this.equip =
      this.reload =
      this.cooldown =
      this.kickX =
      this.kickY =
      this.readyAim =
      this.stride =
        0
    this.sinceMove = this.lastShot = 99
  }
  refill(g: Gun) {
    this.ammo[g] = { clip: specs[g].clip, reserve: specs[g].reserve }
  }
  arm(guns: Gun[]) {
    this.owned = [...guns]
    this.gun = guns[0]
    for (const g of GUNS) this.refill(g)
    this.armor = this.helmet = false
  }
  switchTo(g: Gun) {
    if (!this.owned.includes(g) || g === this.gun) return
    this.gun = g
    this.equip = AIM.swap
    this.reload = this.scope = this.burst = this.readyAim = this.ads = this.zoomBlend = 0
    this.lastShot = 99
  }
  aim() {
    if (this.gun !== 'knife' && !this.reload) this.scope = (this.scope + 1) % (this.gun === 'sniper' ? 3 : 2)
  }
  load() {
    if (!this.equip && !this.reload && this.mag.clip < this.spec.clip && this.mag.reserve > 0) {
      this.reload = this.spec.reload
      this.scope = 0
      return true
    }
    return false
  }
  tick(dt: number, infinite = false, moveHeld = this.speed > 0.1) {
    if (!this.alive) {
      this.deadTime += dt
      return
    }
    this.ads += clamp(this.scope ? 1 - this.ads : -this.ads, -dt / AIM.adsTime, dt / AIM.adsTime)
    // Preserve the current magnification when closing the scope to avoid a one-frame FOV snap.
    if (this.scope)
      this.zoomBlend += clamp(
        (this.scope === 2 ? 1 : 0) - this.zoomBlend,
        -dt / MOTION.zoomTime,
        dt / MOTION.zoomTime,
      )
    else if (!this.ads) this.zoomBlend = 0
    this.equip = Math.max(0, this.equip - dt)
    this.cooldown = Math.max(-dt, this.cooldown - dt)
    this.lastShot += dt
    this.sinceMove = moveHeld ? 0 : this.sinceMove + dt
    this.stride += dt * this.speed
    if (this.reload) {
      this.reload = Math.max(0, this.reload - dt)
      if (!this.reload) {
        const n = Math.min(this.spec.clip - this.mag.clip, this.mag.reserve)
        this.mag.clip += n
        if (!infinite) this.mag.reserve -= n
      }
    }
    if (this.lastShot > AIM.settle) {
      const ease = Math.exp(-dt * AIM.recenter)
      this.burst = 0
      this.kickX *= ease
      this.kickY *= ease
    }
  }
  get spread() {
    const dynamic = !this.grounded
      ? AIM.air
      : this.sinceMove < AIM.stop
        ? this.speed > BODY.walk * BODY.speed + 0.1
          ? AIM.run
          : AIM.walk
        : 0
    const base = this.gun === 'sniper' && this.ads > 0.97 ? 0.018 : this.spec.scatter
    return (
      (base + dynamic + Math.min(this.burst, 12) * AIM.coneGrowth) *
      (this.duck ? AIM.duck : 1) *
      (1 - (1 - AIM.aim) * this.ads) *
      RAD
    )
  }
  fire() {
    if (!this.alive || this.cooldown > 1e-6 || this.equip || this.reload) return false
    if (this.gun !== 'knife') {
      if (!this.mag.clip) {
        this.load()
        return false
      }
      this.mag.clip--
      const k = RAD * (this.duck ? 0.82 : 1) * (this.ads > 0.5 ? 0.78 : 1),
        p = this.spec.pattern
      const index = this.burst < p.length ? this.burst : 4 + ((this.burst - 4) % Math.max(1, p.length - 4))
      this.kickX += (p[index] ?? 0) * k
      this.kickY = Math.min(0.31, this.kickY + this.spec.kick * k * (this.burst < 6 ? 1 : 0.32))
      this.burst++
    }
    this.cooldown =
      60 / this.spec.rpm + (this.lastShot < 60 / this.spec.rpm + 0.025 ? Math.min(this.cooldown, 0) : 0)
    this.lastShot = 0
    return true
  }
}
export function rayBody(o: V, d: V, b: Fighter, limit: number) {
  const s = b.height / BODY.height,
    c = Math.cos(b.yaw),
    sn = Math.sin(b.yaw),
    x = o.x - b.pos.x,
    z = o.z - b.pos.z
  // Inverse actor yaw: shoulder and limb hitboxes turn with the character, including flank shots.
  const origin = new V(c * x + sn * z, o.y - b.pos.y, -sn * x + c * z),
    direction = new V(c * d.x + sn * d.z, d.y, -sn * d.x + c * d.z)
  let distance = limit,
    part: Part | undefined
  function check(zone: Part, dx: number, h: number, w: number, hh: number, depth: number) {
    const t = rayBox(origin, direction, dx, h * s, 0, w, hh * s, depth)
    if (t < distance) {
      distance = t
      part = zone
    }
  }
  check('head', 0, 1.655, 0.346, 0.39, 0.36)
  check('torso', 0, 1.125, 0.49, 0.67, 0.39)
  for (const side of [-1, 1]) {
    check('limb', side * 0.343, 1.1, 0.196, 0.63, 0.32)
    check('limb', side * 0.145, 0.395, 0.22, 0.79, 0.31)
  }
  return part ? { part, distance } : null
}
export function cast(o: V, d: V, targets: Fighter[], limit = AIM.range): Hit {
  const normal = new V()
  let distance = wallRay(o, d, limit, normal),
    id = -1,
    part: Part = 'torso'
  for (const b of targets) {
    if (!b.alive) continue
    const hit = rayBody(o, d, b, distance)
    if (hit) {
      id = b.id
      distance = hit.distance
      part = hit.part
      normal.copy(d).negate()
    }
  }
  return { distance, part, id, point: o.clone().addScaledVector(d, distance), normal }
}
export function damage(g: Gun, b: Fighter, hit: Part, attackDir: V) {
  if (g === 'knife') return dir(b.yaw).dot(attackDir) > AIM.backArc ? AIM.back : specs.knife.damage
  const protectedPart = hit === 'head' ? b.helmet : hit === 'torso' && b.armor
  return Math.round(specs[g].damage * AIM[hit] * (protectedPart ? AIM.armor : 1))
}
export function scatter(f: Fighter, d: V) {
  const a = Math.random() * Math.PI * 2,
    r = Math.sqrt(Math.random()) * f.spread
  return dir(f.yaw + f.kickX + Math.cos(a) * r, f.pitch + f.kickY + Math.sin(a) * r, d)
}
