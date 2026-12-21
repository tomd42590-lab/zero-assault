import * as T from 'three'
import { THROW, TYPES, type Grenade } from '../config/utility'
import type { Canister, Cloud } from '../core/utility'
import { clamp } from '../config/tuning'

const tint = new T.Color(),
  obj = new T.Object3D(),
  axis = new T.Vector3(0, 1, 0),
  delta = new T.Vector3(),
  pos = new T.Vector3()
const colors = { frag: 0xff7739, flash: 0xddf9ff, smoke: 0x8ddabd }
function pool(scene: T.Scene, geo: T.BufferGeometry, material: T.Material, n: number) {
  const mesh = new T.InstancedMesh(geo, material, n)
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.visible = false
  mesh.count = 0
  scene.add(mesh)
  return mesh
}
function stamp(m: T.InstancedMesh, p: T.Vector3, x: number, y = x, z = x, color?: number) {
  obj.position.copy(p)
  obj.scale.set(x, y, z)
  obj.updateMatrix()
  m.setMatrixAt(m.count, obj.matrix)
  if (color) m.setColorAt(m.count, tint.setHex(color))
  m.count++
  obj.quaternion.identity()
}
export class UtilityView {
  private arc
  private ring
  private grenade
  private cap
  private fog
  private spark
  private fire
  private all
  private particles = Array.from({ length: 96 }, () => ({ pos: new T.Vector3(), v: new T.Vector3(), life: 0 }))
  private bursts = Array.from({ length: 6 }, () => ({ pos: new T.Vector3(), life: 0, kind: TYPES[0] as Grenade }))
  private index = 0
  constructor(scene: T.Scene) {
    const basic = (color: number) => new T.MeshBasicMaterial({ color })
    this.arc = pool(scene, new T.CylinderGeometry(1, 1, 1, 5), basic(0xdbff56), 96)
    this.ring = pool(scene, new T.TorusGeometry(0.49, 0.027, 5, 28), basic(0xd1fc50), 1)
    this.grenade = pool(
      scene,
      new T.CylinderGeometry(0.078, 0.085, 0.22, 7),
      new T.MeshLambertMaterial({ color: 0x1c2932 }),
      THROW.max,
    )
    this.cap = pool(scene, new T.CylinderGeometry(0.081, 0.081, 0.08, 7), basic(0xffffff), THROW.max)
    this.fog = pool(
      scene,
      new T.IcosahedronGeometry(1, 1),
      new T.MeshLambertMaterial({ flatShading: true, color: 0xbbc6c7, emissive: 0x343b41, side: T.DoubleSide }),
      THROW.max * 13,
    )
    this.spark = pool(scene, new T.BoxGeometry(), basic(0xffd367), 96)
    this.fire = pool(
      scene,
      new T.IcosahedronGeometry(1, 1),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
      6,
    )
    this.all = [this.arc, this.ring, this.grenade, this.cap, this.fog, this.spark, this.fire]
  }
  clear() {
    for (const m of this.all) {
      m.visible = false
      m.count = 0
    }
    for (const p of this.particles) p.life = 0
    for (const b of this.bursts) b.life = 0
  }
  blast(kind: Grenade, at: T.Vector3) {
    const i = this.index++ % this.bursts.length,
      b = this.bursts[i]
    b.pos.copy(at)
    b.kind = kind
    b.life = 0.32
    if (kind !== 'frag') return
    for (let j = 0; j < 16; j++) {
      const p = this.particles[i * 16 + j]
      p.pos.copy(at)
      p.life = 0.25 + Math.random() * 0.4
      p.v.set(Math.random() - 0.5, Math.random() * 0.85, Math.random() - 0.5).multiplyScalar(11)
    }
  }
  update(flying: readonly Canister[], clouds: readonly Cloud[], preview: readonly T.Vector3[], dt: number) {
    for (const m of this.all) m.count = 0
    for (let i = 2; i < preview.length; i++) {
      const a = preview[i - 1],
        b = preview[i],
        length = delta.subVectors(b, a).length()
      if (length < 0.005) continue
      obj.quaternion.setFromUnitVectors(axis, delta.normalize())
      stamp(this.arc, pos.lerpVectors(a, b, 0.5), 0.011 + i * 0.00045, length * 0.81, 0.011 + i * 0.00045)
    }
    if (preview.length) {
      obj.rotation.x = Math.PI / 2
      stamp(this.ring, pos.copy(preview[preview.length - 1]).addScaledVector(axis, 0.035), 1)
    }
    for (const g of flying) {
      obj.rotation.z = g.rest ? 0 : g.age * 10
      stamp(this.grenade, g.pos, 1)
      obj.rotation.z = g.rest ? 0 : g.age * 10
      stamp(this.cap, g.pos, 1, 1, 1, colors[g.kind])
    }
    for (const c of clouds) {
      const r = c.radius
      stamp(this.fog, c.pos, r * 0.9, r * 0.93, r * 0.9)
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4 + c.life * 0.09,
          dy = Math.sin(i * 2.9) * 0.42,
          rad = Math.sqrt(0.59 ** 2 - dy * dy)
        pos
          .set(Math.cos(a) * rad, dy, Math.sin(a) * rad)
          .multiplyScalar(r)
          .add(c.pos)
        obj.rotation.set(a * 0.7, a, dy)
        stamp(this.fog, pos, r * (0.4 + 0.048 * Math.sin(c.life * 2 + i)))
      }
    }
    for (const p of this.particles) {
      if (p.life <= 0) continue
      p.life -= dt
      p.v.y -= dt * 12
      p.pos.addScaledVector(p.v, dt)
      obj.quaternion.setFromUnitVectors(axis, delta.copy(p.v).normalize())
      stamp(this.spark, p.pos, 0.022, 0.32 * clamp(p.life * 3), 0.022)
    }
    for (const b of this.bursts) {
      if (b.life <= 0) continue
      b.life -= dt
      const f = clamp(b.life / 0.32)
      stamp(this.fire, b.pos, Math.sin(Math.PI * f) * 1.8, f * 2, Math.sin(Math.PI * f) * 1.8, colors[b.kind])
    }
    for (const m of this.all) {
      m.visible = !!m.count
      if (m.visible) {
        m.instanceMatrix.needsUpdate = true
        if (m.instanceColor) m.instanceColor.needsUpdate = true
      }
    }
  }
}
