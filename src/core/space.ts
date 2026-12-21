import { Vector3 as V } from 'three'
import { blocks, arena } from '../config/arenas'
import type { Block } from '../config/port'
import { BODY, MOTION, clamp } from '../config/tuning'

export const up = new V(0, 1, 0)
export const dir = (yaw: number, pitch = 0, out = new V()) =>
  out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
export const bearing = (a: V, b: V) => Math.atan2(b.x - a.x, a.z - b.z)
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export function top(b: Block, z: number) {
  return b.y + b.h * (b.kind === 'ramp' ? clamp(0.5 + (b.z - z) / b.d) : 1)
}
const EPS = 1e-5
export function overlaps(b: Block, x: number, z: number, r: number) {
  const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2),
    dz = Math.max(0, Math.abs(z - b.z) - b.d / 2)
  return dx * dx + dz * dz < r * r - EPS * EPS
}
export function clearAt(p: V, h: number, r = BODY.radius) {
  return !blocks.some((b) => b.y < p.y + h - EPS && top(b, p.z) > p.y + EPS && overlaps(b, p.x, p.z, r))
}
export class Motion {
  pos = new V()
  velocity = new V()
  grounded = true
  duck = false
  eye = BODY.eye
  get height() {
    return this.duck ? BODY.duckHeight : BODY.height
  }
  reset(x: number, z: number, y = 0) {
    this.pos.set(x, y, z)
    this.velocity.setScalar(0)
    this.grounded = true
    this.duck = false
    this.eye = BODY.eye
  }
  step(dt: number, mx: number, mz: number, jump = false, crouch = false, response = 0) {
    const { pos: p, velocity: v } = this,
      r = BODY.radius
    this.duck = crouch || (this.duck && !clearAt(p, BODY.height))
    this.eye += ((this.duck ? BODY.duckEye : BODY.eye) - this.eye) * (1 - Math.exp(-BODY.eyeRate * dt))
    const accel = (this.grounded ? (mx || mz ? BODY.acceleration : BODY.brake) : BODY.airControl) * dt
    const rate = !(mx || mz) ? MOTION.brake : mx * v.x + mz * v.z < 0 ? MOTION.reverse : MOTION.rise
    const distance = Math.hypot(mx - v.x, mz - v.z)
    // Player-only ground response. Bots retain their tested acceleration and air control.
    const k =
      response && this.grounded
        ? distance < MOTION.snap
          ? 1
          : 1 - Math.exp(-dt * rate * response)
        : Math.min(1, accel / (distance || 1))
    v.x += (mx - v.x) * k
    v.z += (mz - v.z) * k
    if (jump && this.grounded && !this.duck) {
      v.y = BODY.jump
      this.grounded = false
    }
    const n = Math.max(1, Math.ceil((Math.hypot(v.x, v.z) * dt) / (r * 0.42)))
    for (let i = 0; i < n; i++) {
      const oldX = p.x,
        oldZ = p.z
      p.x += (v.x * dt) / n
      p.z += (v.z * dt) / n
      // Circle vs rectangles, resolve along the contact normal rather than zeroing both axes at corners.
      for (let pass = 0; pass < 3; pass++) {
        let resolved = false
        for (const b of blocks) {
          const dx = p.x - b.x,
            dz = p.z - b.z
          if (
            Math.abs(dx) >= b.w / 2 + r ||
            Math.abs(dz) >= b.d / 2 + r ||
            b.y >= p.y + this.height - EPS ||
            top(b, p.z) <= p.y + (this.grounded ? BODY.step : EPS)
          )
            continue
          const nx = dx - clamp(dx, -b.w / 2, b.w / 2),
            nz = dz - clamp(dz, -b.d / 2, b.d / 2),
            l = Math.hypot(nx, nz)
          if (l >= r || l < EPS) continue
          p.x += nx * ((r + EPS) / l - 1)
          p.z += nz * ((r + EPS) / l - 1)
          resolved = true
        }
        if (!resolved) break
        if (pass === 2 && !clearAt(p, this.height)) {
          // Two converging convex corners can push into each other. Keep the last valid substep.
          p.x = oldX
          p.z = oldZ
        }
      }
    }
    p.x = clamp(p.x, -arena.width / 2 + r, arena.width / 2 - r)
    p.z = clamp(p.z, -arena.depth / 2 + r, arena.depth / 2 - r)
    let floor = 0,
      ceil = Infinity
    for (const b of blocks) {
      if (!overlaps(b, p.x, p.z, r)) continue
      const y = top(b, p.z)
      if (y <= p.y + (this.grounded ? BODY.step : EPS)) floor = Math.max(y, floor)
      if (b.y >= p.y + this.height - EPS) ceil = Math.min(b.y - this.height, ceil)
    }
    v.y -= BODY.gravity * dt
    const ny = p.y + v.y * dt
    this.grounded = ny <= floor + EPS || (this.grounded && p.y - floor <= BODY.step)
    if (ny >= ceil || this.grounded) v.y = 0
    p.y = this.grounded ? floor : Math.min(ceil, ny)
  }
}
// Slab intersection. The ramp uses the same inclined upper plane as movement.
export function rayBox(
  o: V,
  d: V,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  breadth: number,
  ramp = false,
  normal?: V,
) {
  let near = -Infinity,
    far = Infinity,
    axis = 0,
    sign = 1
  for (let i = 0; i < 3; i++) {
    const a = i === 0 ? o.x - x : i === 1 ? o.y - y : o.z - z,
      v = i === 0 ? d.x : i === 1 ? d.y : d.z,
      size = (i === 0 ? w : i === 1 ? h : breadth) / 2
    if (Math.abs(v) < 1e-9) {
      if (Math.abs(a) > size) return Infinity
      continue
    }
    const t1 = (-size - a) / v,
      t2 = (size - a) / v,
      lo = Math.min(t1, t2)
    if (lo > near) {
      near = lo
      axis = i
      sign = v > 0 ? -1 : 1
    }
    far = Math.min(far, Math.max(t1, t2))
    if (far < near || far < 0) return Infinity
  }
  if (ramp) {
    const a = o.y - y + ((o.z - z) * h) / breadth,
      v = d.y + (d.z * h) / breadth
    if (Math.abs(v) < 1e-9) {
      if (a > 0) return Infinity
    } else if (v > 0) far = Math.min(far, -a / v)
    else if (-a / v > near) {
      near = -a / v
      axis = 3
    }
    if (far < near || far < 0) return Infinity
  }
  if (normal) {
    if (axis === 3) normal.set(0, 1, h / breadth).normalize()
    else normal.setScalar(0).setComponent(axis, sign)
  }
  return Math.max(0, near)
}
const tempNormal = new V()
export function wallRay(o: V, d: V, max = Infinity, normal?: V) {
  let t = d.y < 0 ? Math.min(max, -o.y / d.y) : max
  normal?.copy(up)
  for (const b of blocks) {
    const n = rayBox(
      o,
      d,
      b.x,
      b.y + b.h / 2,
      b.z,
      b.w,
      b.h,
      b.d,
      b.kind === 'ramp',
      normal ? tempNormal : undefined,
    )
    if (n < t) {
      t = n
      normal?.copy(tempNormal)
    }
  }
  return t
}
const delta = new V()
export function hasSight(a: V, b: V) {
  const l = delta.subVectors(b, a).length()
  return l < 0.01 || wallRay(a, delta.normalize(), l) >= l - 0.01
}
