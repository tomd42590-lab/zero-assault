import * as T from 'three'
import { AIM, BODY, GUNS, specs, type Gun } from '../config/tuning'
import type { Fighter } from '../core/combat'

// Local metres, +Y up, -Z forward. All members of the squad share one pool of
// instanced rigid parts. Even both sides of a pair of limbs use the same batch.
const black = 0x111824,
  graphite = 0x233043,
  cloth = 0x384a60,
  slate = 0x61768b
const red = 0xd62f24,
  hot = 0xff5024,
  flame = 0xff832e,
  bone = 0xffefd2
const lens = 0x103950,
  glass = 0x30bccc,
  ice = 0xa1ffff
const codes = [0xfff1ca, 0x40ffee, 0xffcf24, 0x96b2ff, 0xb4ff58]
const smooth = T.MathUtils.smoothstep,
  mix = T.MathUtils.lerp
const down = new T.Vector3(0, -1, 0)
const teamSize = 5

type Point = [number, number, number]

/** Coalesce flat facets with per-face paint instead of groups or material slots. */
class Builder {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private rgb = new T.Color()

  face(color: number, points: Point[], shade = 1) {
    const first = this.positions.length / 3
    const c = this.rgb.setHex(color).multiplyScalar(shade)
    for (const pt of points) {
      this.positions.push(...pt)
      this.colors.push(c.r, c.g, c.b)
    }
    for (let i = 2; i < points.length; i++) this.indices.push(first, first + i - 1, first + i)
  }

  // Octagonal cross sections with independent top taper and shear; zero bevel
  // gives simple four-sided hardware. Rings wind CCW looking down from +Y.
  block(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    bevel = 0,
    taper = 1,
    dx = 0,
    dz = 0,
    trim = color,
  ) {
    const a = w / 2,
      b = d / 2,
      k = Math.min(a * 0.96, b * 0.96, bevel)
    const path = k
      ? [
          [-a + k, b],
          [a - k, b],
          [a, b - k],
          [a, -b + k],
          [a - k, -b],
          [-a + k, -b],
          [-a, -b + k],
          [-a, b - k],
        ]
      : [
          [-a, b],
          [a, b],
          [a, -b],
          [-a, -b],
        ]
    const lo: Point[] = path.map(([u, v]) => [x + u - dx / 2, y - h / 2, z + v - dz / 2])
    const hi: Point[] = path.map(([u, v]) => [x + u * taper + dx / 2, y + h / 2, z + v * taper + dz / 2])
    for (let i = 0; i < path.length; i++) {
      const j = (i + 1) % path.length
      this.face(k && i % 2 ? trim : color, [lo[i], lo[j], hi[j], hi[i]])
    }
    this.face(hi.length === 8 ? trim : color, hi)
    this.face(color, lo.reverse(), 0.77)
  }

  tube(color: number, x: number, y: number, z: number, r: number, depth: number, r2 = r) {
    const ring = (rad: number, at: number) =>
      Array.from({ length: 8 }, (_, i): Point => {
        const a = ((i + 0.5) * Math.PI) / 4
        return [x + rad * Math.cos(a), y + rad * Math.sin(a), at]
      })
    const front = ring(r, z - depth / 2),
      back = ring(r2, z + depth / 2)
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      this.face(color, [front[i], front[j], back[j], back[i]])
    }
    this.face(color, front.reverse())
    this.face(color, back)
  }

  finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
}

// The origin is the hip joint, 0.82 m above the soles. Clear gaps between the
// red plates reveal a charcoal carrier, with bold light/dark breaks at range.
function carrier() {
  const b = new Builder()
  b.block(graphite, 0, 0.04, 0, 0.42, 0.22, 0.32, 0.06, 1.06)
  b.block(cloth, 0, 0.334, 0, 0.376, 0.56, 0.276, 0.058, 1.29, 0, -0.017)
  b.block(red, 0, 0.4, -0.035, 0.452, 0.389, 0.328, 0.068, 1.12, 0, -0.023, hot)
  b.block(black, 0, 0.605, 0, 0.34, 0.115, 0.292, 0.064, 0.88)
  b.block(hot, 0, 0.438, -0.18, 0.338, 0.23, 0.107, 0.03, 1.21, 0, -0.034, flame)
  b.block(black, 0, 0.428, -0.242, 0.05, 0.197, 0.026, 0, 1, 0, -0.027)
  b.block(graphite, 0, 0.133, -0.002, 0.47, 0.112, 0.351, 0.058)
  b.block(slate, 0, 0.134, -0.181, 0.118, 0.073, 0.033)
  b.block(black, 0, 0.134, -0.201, 0.062, 0.038, 0.013)
  for (const s of [-1, 1]) {
    b.block(graphite, s * 0.198, 0.489, -0.171, 0.063, 0.239, 0.086, 0.015, 1, -s * 0.062, 0)
    b.block(bone, s * 0.193, 0.499, -0.217, 0.05, 0.036, 0.009, 0, 1, -s * 0.01)
    b.block(black, s * 0.215, 0.119, 0.002, 0.108, 0.147, 0.239, 0.024)
    b.block(red, s * 0.215, 0.14, -0.119, 0.088, 0.058, 0.029)
    for (const x of [0.066, 0.166]) {
      b.block(graphite, s * x, 0.257, -0.198, 0.086, 0.151, 0.088, 0.011, 0.96)
      b.block(cloth, s * x, 0.3, -0.202, 0.091, 0.053, 0.105, 0.012)
      b.block(flame, s * x, 0.311, -0.256, 0.046, 0.014, 0.006)
    }
  }
  // Rear plate, radio pack, twin reflective rescue bars and a utility pull loop.
  b.block(graphite, 0, 0.39, 0.171, 0.378, 0.39, 0.141, 0.039, 1.03)
  b.block(hot, 0, 0.403, 0.237, 0.313, 0.306, 0.07, 0.021, 0.94)
  for (const s of [-1, 1]) b.block(bone, s * 0.063, 0.411, 0.276, 0.122, 0.032, 0.009, 0, 1, s * 0.038)
  b.block(black, 0, 0.558, 0.212, 0.176, 0.043, 0.061, 0.018)
  b.block(slate, -0.171, 0.496, 0.201, 0.077, 0.154, 0.075, 0.02)
  b.block(black, -0.171, 0.622, 0.201, 0.016, 0.126, 0.016)
  return b.finish()
}

// Seat at y=1.62. A dark wraparound window, knife-bright brow and vented mask
// keep the face distinct against both sunlit containers and shadowed doorways.
function helmet() {
  const b = new Builder()
  b.block(black, 0, -0.039, 0, 0.294, 0.263, 0.286, 0.075, 1.09)
  b.block(graphite, 0, 0.033, -0.04, 0.33, 0.153, 0.305, 0.062, 1.07)
  b.block(lens, 0, 0.018, -0.16, 0.291, 0.094, 0.105, 0.049, 1.09, 0, 0, glass)
  b.block(glass, 0, 0.028, -0.214, 0.217, 0.046, 0.013, 0, 1.18)
  b.block(ice, 0, 0.043, -0.222, 0.211, 0.012, 0.005)
  b.block(black, 0, -0.076, -0.156, 0.136, 0.109, 0.112, 0.028, 0.87, 0, -0.025)
  b.block(slate, 0, -0.082, -0.217, 0.085, 0.073, 0.028, 0.012, 0.87, 0, -0.009)
  for (let i = 0; i < 3; i++) b.block(black, 0, -0.1 + 0.018 * i, -0.234, 0.066, 0.009, 0.012)
  for (const s of [-1, 1]) {
    b.block(red, s * 0.104, -0.069, -0.115, 0.082, 0.127, 0.139, 0.031, 0.92, s * 0.04, -0.014, hot)
    b.block(black, s * 0.17, 0.016, 0.016, 0.062, 0.161, 0.15, 0.021, 0.9)
    b.block(hot, s * 0.193, 0.029, 0.019, 0.04, 0.107, 0.108, 0.019)
  }
  b.block(hot, 0, 0.123, 0.005, 0.389, 0.161, 0.391, 0.089, 0.79, 0, 0.025, flame)
  b.block(red, 0, 0.089, -0.033, 0.404, 0.053, 0.409, 0.085, 1, 0, 0.004, hot)
  b.block(black, 0, 0.068, -0.15, 0.334, 0.028, 0.177, 0.036)
  b.block(graphite, 0, 0.201, 0.001, 0.24, 0.037, 0.28, 0.045, 0.8)
  b.block(black, 0, 0.137, 0.186, 0.154, 0.048, 0.04)
  return b.finish()
}

// Per-operator helmet stripe, unit pips and attachments give five readable
// profiles without cloning the expensive base body or changing its silhouette.
function insignia(index: number) {
  const b = new Builder(),
    color = codes[index]
  b.block(color, 0, 0.135, -0.184, 0.077, 0.111, 0.048, 0, 0.89, 0, 0.055)
  b.block(color, 0, 0.216, 0, 0.069, 0.013, 0.26)
  b.block(color, 0, 0.139, 0.209, 0.112, 0.027, 0.009)
  if (index === 0) {
    b.block(black, 0, 0.152, -0.174, 0.131, 0.068, 0.059, 0.013, 1, 0, 0.029)
    b.block(color, 0, 0.153, -0.209, 0.078, 0.038, 0.019)
  } else if (index === 1) {
    b.block(graphite, -0.197, 0.079, -0.035, 0.063, 0.089, 0.2, 0.016)
    b.tube(color, -0.198, 0.084, -0.143, 0.031, 0.037)
  } else if (index === 2) {
    for (const s of [-1, 1]) b.block(color, s * 0.108, 0.134, -0.169, 0.037, 0.111, 0.041, 0, 1, -s * 0.015, 0.05)
  } else if (index === 3) {
    b.block(graphite, 0, 0.114, -0.193, 0.193, 0.062, 0.069, 0.019)
    for (const s of [-1, 1]) b.tube(color, s * 0.049, 0.118, -0.23, 0.026, 0.02)
  } else {
    b.block(black, 0.179, 0.136, 0.019, 0.061, 0.137, 0.148, 0.012)
    b.block(color, 0.183, 0.145, 0.019, 0.066, 0.031, 0.14)
    b.block(graphite, 0.188, 0.219, 0.046, 0.014, 0.078, 0.014)
  }
  return b.finish()
}

// Vertical limb meshes run from y=0 at the parent towards y=-1. Their length
// is set from the animated joint distance; cuffs overlap the next segment.
function limb(which: 'thigh' | 'shin' | 'boot' | 'sleeve' | 'bracer') {
  const b = new Builder()
  if (which === 'thigh') {
    b.block(cloth, 0, -0.48, 0, 0.166, 1.2, 0.19, 0.037, 1.25, 0, 0, graphite)
    b.block(black, 0, -0.44, 0, 0.218, 0.166, 0.232, 0.032)
    b.block(graphite, 0, -0.49, -0.117, 0.156, 0.448, 0.071, 0.024)
    b.block(red, 0, -0.354, -0.154, 0.137, 0.114, 0.02)
  } else if (which === 'shin') {
    b.block(graphite, 0, -0.51, 0, 0.141, 1.04, 0.151, 0.033, 1.21, 0, 0, cloth)
    b.block(black, 0, -0.068, -0.06, 0.195, 0.59, 0.163, 0.049, 1.02)
    b.block(slate, 0, -0.048, -0.137, 0.127, 0.337, 0.046, 0.019, 1.14)
    b.block(hot, 0, -0.076, -0.164, 0.114, 0.102, 0.011)
    b.block(black, 0, -0.843, 0, 0.159, 0.244, 0.18, 0.026)
  } else if (which === 'boot') {
    b.block(black, 0, 0.038, -0.049, 0.179, 0.076, 0.299, 0.042)
    b.block(graphite, 0, 0.102, -0.049, 0.174, 0.115, 0.286, 0.042, 0.89, 0, 0.025, cloth)
    b.block(black, 0, 0.091, -0.157, 0.173, 0.068, 0.084, 0.021, 0.91)
    b.block(slate, 0, 0.15, -0.093, 0.123, 0.027, 0.063)
  } else if (which === 'sleeve') {
    b.block(graphite, 0, -0.54, 0, 0.146, 1.08, 0.167, 0.032, 1.12, 0, 0, cloth)
    b.block(red, 0, -0.135, 0, 0.207, 0.68, 0.213, 0.039, 0.89, 0, 0, hot)
    b.block(hot, 0, 0.14, 0, 0.186, 0.243, 0.201, 0.043, 0.83, 0, 0, flame)
    b.block(bone, 0, -0.274, 0, 0.211, 0.097, 0.217, 0.042)
    b.block(black, 0, -0.961, 0, 0.167, 0.342, 0.18, 0.037)
  } else {
    b.block(cloth, 0, -0.48, 0, 0.117, 1.05, 0.125, 0.024, 1.22, 0, 0, graphite)
    b.block(black, 0, -0.52, 0, 0.133, 0.609, 0.145, 0.032, 1.14)
    b.block(red, 0, -0.45, 0, 0.145, 0.284, 0.159, 0.033, 1.04, 0, 0, hot)
    b.block(black, 0, -0.974, 0, 0.14, 0.388, 0.145, 0.037, 0.87)
    b.block(graphite, 0, -0.984, -0.022, 0.129, 0.282, 0.132, 0.034)
  }
  return b.finish()
}

const muzzleZ: Record<Gun, number> = { knife: -0.31, pistol: -0.212, smg: -0.433, rifle: -0.642, sniper: -0.91 }
const graspZ: Record<Gun, number> = { knife: -0.04, pistol: -0.054, smg: -0.215, rifle: -0.28, sniper: -0.311 }

// Reduced third-person weapons: one batch per equipped type, independent of the
// first-person assets and with bore lengths shared by the flash attachment.
function firearm(gun: Gun) {
  const b = new Builder(),
    z = muzzleZ[gun]
  b.block(black, 0, -0.026, 0, 0.053, 0.161, 0.076, 0.011, 0.94, 0, -0.026)
  if (gun === 'knife') {
    b.block(hot, 0, 0.046, -0.046, 0.056, 0.156, 0.032, 0.009)
    b.block(slate, 0, 0.046, -0.156, 0.022, 0.062, 0.201, 0, 0.94, 0, 0.011)
    b.face(bone, [
      [0, 0.07, z],
      [0, 0.086, -0.244],
      [0, 0.013, -0.224],
    ])
    b.face(bone, [
      [0, 0.013, -0.224],
      [0, 0.086, -0.244],
      [0, 0.07, z],
    ])
  } else if (gun === 'pistol') {
    b.block(graphite, 0, 0.051, -0.08, 0.056, 0.078, 0.249, 0.009)
    b.block(slate, 0, 0.075, -0.111, 0.06, 0.047, 0.186, 0.007)
    b.block(flame, 0, 0.075, -0.175, 0.064, 0.041, 0.034)
    b.block(black, 0, 0.101, 0.017, 0.054, 0.02, 0.025)
    b.tube(black, 0, 0.059, z + 0.012, 0.02, 0.032)
  } else {
    const short = gun === 'smg',
      scoped = gun === 'sniper'
    const front = short ? -0.31 : scoped ? -0.562 : -0.455
    b.block(black, 0, 0.029, 0.147, 0.077, 0.113, 0.214, 0.013)
    b.block(graphite, 0, 0.04, front / 2 + 0.028, 0.092, 0.124, 0.056 - front, 0.013, 1, 0, 0, slate)
    b.block(black, 0, 0.107, -0.09, 0.074, 0.027, 0.305, 0.007)
    b.block(graphite, 0, -0.058, -0.125, 0.059, short ? 0.221 : 0.182, 0.095, 0.009, 1, 0, 0.044)
    b.block(red, 0, -0.131, -0.139, 0.063, 0.028, 0.101)
    b.block(short ? hot : slate, 0, 0.051, front + 0.091, 0.104, 0.099, 0.184, 0.016)
    for (let i = 0; i < 3; i++) b.block(black, 0, 0.056, front + 0.042 + i * 0.043, 0.108, 0.04, 0.019)
    b.tube(black, 0, 0.059, (front + z) / 2, 0.024, front - z)
    b.tube(graphite, 0, 0.059, z + (scoped ? 0.077 : 0.041), scoped ? 0.041 : 0.033, scoped ? 0.154 : 0.082)
    b.tube(flame, 0, 0.059, z + 0.062, 0.043, 0.017)
    if (scoped) {
      b.block(black, 0, 0.128, -0.102, 0.058, 0.069, 0.155)
      b.tube(black, 0, 0.178, -0.103, 0.043, 0.386)
      b.tube(graphite, 0, 0.178, -0.258, 0.069, 0.142, 0.042)
      b.tube(glass, 0, 0.178, -0.333, 0.051, 0.012)
      b.block(slate, 0, 0.219, -0.071, 0.053, 0.052, 0.053, 0.009)
    } else {
      b.block(black, 0, 0.128, front + 0.019, 0.045, 0.063, 0.037)
      b.block(black, 0, 0.132, 0.004, 0.069, 0.037, 0.051)
    }
  }
  return b.finish()
}

/** Solid camera-independent starburst, hot centre with tapered side spurs. */
function flare() {
  const b = new Builder()
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * i) / 8,
      z = i % 2 ? -0.066 : -0.043
    const pt = (angle: number, r: number, depth: number): Point => [
      r * Math.cos(angle),
      r * Math.sin(angle),
      depth,
    ]
    const l = pt(a, i % 2 ? 0.146 : 0.064, z),
      r = pt(a + Math.PI / 8, i % 2 ? 0.064 : 0.146, z)
    b.face(i % 2 ? flame : 0xffdb4a, [r, l, [0, 0, -0.274]])
    b.face(0xffad37, [l, r, [0, 0, 0.024]])
  }
  b.tube(0xfff8ce, 0, 0, -0.142, 0.039, 0.297, 0.081)
  return b.finish()
}

function contactShadow() {
  // Baked radial alpha on a horizontal fan; no texture, depth writes or shadow maps.
  const geometry = new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2)
  const colors = new Float32Array(4 * geometry.getAttribute('position').count)
  colors[3] = 0.74
  geometry.setAttribute('color', new T.BufferAttribute(colors, 4))
  return geometry
}

export class Operatives {
  private readonly batches: T.InstancedMesh[] = []
  private readonly paint = new T.MeshLambertMaterial({ vertexColors: true, toneMapped: false })
  private readonly signal = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  private readonly glow = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  private readonly shade = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    fog: false,
  })
  private readonly chest: T.InstancedMesh
  private readonly head: T.InstancedMesh
  private readonly patches: T.InstancedMesh[]
  private readonly weapons: Record<Gun, T.InstancedMesh>
  private readonly flash: T.InstancedMesh
  private readonly shadow: T.InstancedMesh
  private readonly thigh: T.InstancedMesh
  private readonly shin: T.InstancedMesh
  private readonly boot: T.InstancedMesh
  private readonly sleeve: T.InstancedMesh
  private readonly bracer: T.InstancedMesh

  // Reused scratch rig. Matrices are copied to the instance buffers before the
  // next actor; there are no persistent animation timers or gameplay side effects.
  private readonly root = new T.Matrix4()
  private readonly body = new T.Matrix4()
  private readonly torso = new T.Matrix4()
  private readonly weapon = new T.Matrix4()
  private readonly part = new T.Matrix4()
  private readonly transform = new T.Object3D()
  private readonly a = new T.Vector3()
  private readonly b = new T.Vector3()
  private readonly c = new T.Vector3()
  private readonly v = new T.Vector3()

  constructor(scene: T.Scene) {
    const batch = (
      name: string,
      geometry: T.BufferGeometry,
      material: T.Material = this.paint,
      max = teamSize,
    ) => {
      const m = new T.InstancedMesh(geometry, material, max)
      m.name = `Operatives / ${name}`
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      // The pool is small; a static instance bounding sphere would become stale
      // when a squad changes lanes. Avoid per-frame merged bound computations.
      m.frustumCulled = false
      m.count = 0
      m.visible = false
      scene.add(m)
      this.batches.push(m)
      return m
    }
    this.chest = batch('carrier', carrier())
    this.head = batch('helmet', helmet())
    this.patches = codes.map((_, i) => batch(`unit ${i + 1}`, insignia(i), this.signal, 1))
    this.weapons = {} as Record<Gun, T.InstancedMesh>
    for (const gun of GUNS) this.weapons[gun] = batch(gun, firearm(gun))
    this.thigh = batch('thighs', limb('thigh'), this.paint, teamSize * 2)
    this.shin = batch('shins', limb('shin'), this.paint, teamSize * 2)
    this.boot = batch('boots', limb('boot'), this.paint, teamSize * 2)
    this.sleeve = batch('pauldrons', limb('sleeve'), this.paint, teamSize * 2)
    this.bracer = batch('gloves', limb('bracer'), this.paint, teamSize * 2)
    this.flash = batch('muzzle flash', flare(), this.glow)
    this.shadow = batch('contact shadows', contactShadow(), this.shade)
  }

  private put(m: T.InstancedMesh, matrix: T.Matrix4) {
    m.setMatrixAt(m.count++, matrix)
  }

  private pose(
    out: T.Matrix4,
    parent: T.Matrix4 | null,
    x: number,
    y: number,
    z: number,
    pitch = 0,
    yaw = 0,
    roll = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ) {
    const t = this.transform
    t.position.set(x, y, z)
    t.rotation.set(pitch, yaw, roll, 'YXZ')
    t.scale.set(sx, sy, sz)
    t.updateMatrix()
    if (parent) out.multiplyMatrices(parent, t.matrix)
    else out.copy(t.matrix)
  }

  private link(mesh: T.InstancedMesh, start: T.Vector3, end: T.Vector3) {
    const t = this.transform,
      axis = this.v.subVectors(end, start)
    t.position.copy(start)
    t.scale.set(1, axis.length(), 1)
    t.quaternion.setFromUnitVectors(down, axis.normalize())
    t.updateMatrix()
    this.put(mesh, t.matrix)
  }

  private animate(actor: Fighter, time: number) {
    const { pos, gun, id, lastShot, deadTime } = actor
    const dead = !actor.alive || deadTime > 0
    const fall = smooth(deadTime, 0.025, 0.61)
    const impact = Math.sin(Math.PI * smooth(deadTime, 0.57, 0.81))
    const lean = id % 2 ? -1 : 1
    const crouch = actor.duck ? 1 - fall : 0
    const walk = dead ? 0 : Math.min(1, actor.speed / BODY.speed)
    const step = actor.stride * 3.95 + id * 2.36
    const sway = Math.sin(step) * walk,
      lift = Math.cos(step) * walk
    const breathe = dead ? 0 : Math.sin(time * 2.87 + id) * 0.008
    const pelvis = 0.82 - 0.452 * crouch - Math.abs(lift) * 0.047
    const reload = !dead && actor.reload > 0 && specs[gun].reload > 0 ? 1 - actor.reload / specs[gun].reload : 0
    const tip = smooth(reload, 0, 0.22) * (1 - smooth(reload, 0.74, 1))
    const reach = smooth(reload, 0.12, 0.39) * (1 - smooth(reload, 0.5, 0.8))
    const recoil = dead ? 0 : 1 - smooth(lastShot, 0.022, 0.145)
    const equip = (actor.equip / AIM.swap) * (1 - fall)
    const aim = T.MathUtils.clamp(actor.pitch, -0.81, 0.82) * (1 - fall)
    const pitch = (fall * Math.PI) / 2 - impact * 0.065
    // Pivot about the pelvis: the feet initially brace, then the shoulders
    // strike and rebound. Keep the shadow on the ground rather than the rig.
    this.pose(this.root, null, pos.x, pos.y, pos.z, 0, -actor.yaw)
    if (actor.grounded || dead) {
      this.pose(this.part, this.root, 0, 0.012, 0.026 + fall * 0.32, 0, 0, 0, 0.575, 1, 0.45 + fall * 0.96)
      this.put(this.shadow, this.part)
    }
    this.pose(
      this.body,
      this.root,
      0,
      pelvis * Math.cos(pitch) + 0.275 * Math.sin(pitch),
      0.58 * fall,
      pitch,
      lean * fall * 0.19,
      lean * fall * 0.075,
    )
    this.pose(
      this.torso,
      this.body,
      0.018 * sway,
      breathe,
      0,
      -0.04 * walk - 0.112 * crouch + aim * 0.17,
      0.065 * sway,
      -0.032 * sway,
      1,
      1 - 0.144 * crouch,
      1,
    )
    this.put(this.chest, this.torso)
    this.pose(this.part, this.torso, 0, 0.8, -0.036, aim * 0.59 - fall * 0.17, 0, -lean * fall * 0.24)
    this.put(this.head, this.part)
    this.put(this.patches[id - 1], this.part)

    // Feet pendulate along the actual travel vector, including lateral strafes.
    // The positive half of each stride lifts the trailing foot clear of the ground.
    const vx = actor.velocity.x,
      vz = actor.velocity.z,
      sy = Math.sin(actor.yaw),
      cy = Math.cos(actor.yaw)
    const inv = 1 / Math.max(0.01, actor.speed)
    const strideX = (cy * vx + sy * vz) * inv * 0.163 * sway
    const strideZ = (cy * vz - sy * vx) * inv * 0.336 * sway
    for (let s = -1; s <= 1; s += 2) {
      const x = s * (0.15 + 0.038 * crouch + 0.086 * fall + strideX)
      const z = s * (0.061 + strideZ + 0.087 * crouch) - fall * 0.062
      const y = -pelvis + Math.max(0, s * lift) * 0.153 + 0.042 * fall
      this.a.set(s * 0.132, 0, 0).applyMatrix4(this.body)
      this.b
        .set(
          s * (0.157 + 0.06 * crouch + 0.068 * fall + strideX * 0.47),
          y * 0.47,
          -0.064 - 0.279 * crouch + z * 0.57 - Math.max(0, s * lift) * 0.127 - 0.103 * fall,
        )
        .applyMatrix4(this.body)
      this.c.set(x, y + 0.123, z).applyMatrix4(this.body)
      this.link(this.thigh, this.a, this.b)
      this.link(this.shin, this.b, this.c)
      this.pose(this.part, this.body, x, y, z, 0.18 * Math.max(0, -s * lift), -s * (0.092 + 0.44 * fall), 0)
      this.put(this.boot, this.part)
    }

    const knife = gun === 'knife',
      sidearm = gun === 'pistol'
    const slash = knife && !dead ? smooth(lastShot, 0, 0.144) * (1 - smooth(lastShot, 0.15, 0.422)) : 0
    const tuck = sidearm ? 0.135 : 0
    // During the fall the grip rolls outward and the barrel comes to rest
    // alongside the hip, rather than pointing straight up from a prone body.
    this.pose(
      this.weapon,
      this.torso,
      0.114 - 0.085 * tip - 0.29 * slash + 0.327 * fall,
      0.468 + aim * 0.225 - 0.073 * tip - 0.127 * equip + 0.023 * recoil - 0.263 * fall,
      mix(-0.335 - tuck + 0.074 * tip + 0.044 * recoil, 0.178, fall),
      aim * 0.81 + 0.115 * recoil + 0.43 * tip - 0.64 * equip - 1.535 * fall + 0.27 * slash,
      -0.034 + 0.21 * tip - 0.68 * slash - 0.07 * fall,
      -0.89 * tip + 1.48 * fall,
    )
    this.put(this.weapons[gun], this.weapon)
    for (let s = -1; s <= 1; s += 2) {
      const support = s < 0
      this.a.set(s * 0.302, 0.514, 0).applyMatrix4(this.torso)
      this.b
        .set(
          s * (0.367 + 0.051 * walk + 0.127 * fall),
          0.248 + aim * 0.153 - 0.057 * tip - 0.083 * fall,
          -0.164 - tuck * 0.54 - (support ? 0.063 : 0) + 0.105 * reach + 0.254 * fall,
        )
        .applyMatrix4(this.torso)
      this.c
        .set(support ? -0.052 : 0.01, support ? -0.008 : -0.021, support ? graspZ[gun] : 0)
        .applyMatrix4(this.weapon)
      if (support) {
        this.v.set(-0.233, 0.122, -0.191).applyMatrix4(this.torso)
        this.c.lerp(this.v, Math.max(reach, fall, knife ? 0.65 : 0))
      }
      this.link(this.sleeve, this.a, this.b)
      this.link(this.bracer, this.b, this.c)
    }
    if (!dead && !knife && lastShot < 0.076 && !actor.reload && !actor.equip) {
      const size = (sidearm ? 0.76 : 1.1) * (1 - smooth(lastShot, 0.021, 0.076))
      this.pose(
        this.part,
        this.weapon,
        0,
        0.059,
        muzzleZ[gun],
        0,
        0,
        (time - lastShot) * 19 + id,
        size,
        size,
        size,
      )
      this.put(this.flash, this.part)
    }
  }

  update(actors: readonly Fighter[], time: number): void {
    for (const batch of this.batches) batch.count = 0
    let seen = 0
    for (const actor of actors) {
      if (actor.id < 1 || actor.id > teamSize) continue
      const bit = 1 << actor.id
      if (seen & bit) continue
      seen |= bit
      this.animate(actor, time)
    }
    for (const batch of this.batches) {
      batch.visible = batch.count !== 0
      if (batch.visible) batch.instanceMatrix.needsUpdate = true
    }
  }

  dispose(): void {
    for (const batch of this.batches) {
      batch.removeFromParent()
      batch.geometry.dispose()
      batch.dispose()
    }
    this.paint.dispose()
    this.signal.dispose()
    this.glow.dispose()
    this.shade.dispose()
  }
}
