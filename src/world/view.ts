import * as T from 'three'
import { AIM, MOTION, PERF, clamp, type Settings } from '../config/tuning'
import { arena, arenas, type Arena } from '../config/arenas'
import { buildCanyon } from './canyon'
import type { Game, Shot } from '../core/game'
import { buildHarbor } from './harbor'
import { ViewModel } from './viewModel'
import { Operatives } from './operatives'
import { UtilityView } from './utilityView'

const axisZ = new T.Vector3(0, 0, 1)
const matrix = new T.Object3D(),
  temp = new T.Vector3()
function target() {
  const g = new T.Group()
  function slab(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: c }))
    m.position.set(x, y, z)
    g.add(m)
  }
  const dark = 0x263141
  slab(0, 1.65, 0, 0.34, 0.38, 0.36, 0xff5b24)
  slab(0, 1.13, 0, 0.49, 0.67, 0.39, 0xfff1cf)
  for (const s of [-1, 1]) {
    slab(0.34 * s, 1.1, 0, 0.18, 0.63, 0.32, dark)
    slab(0.145 * s, 0.395, 0, 0.21, 0.79, 0.31, dark)
  }
  for (let i = 0; i < 3; i++) {
    const ring = new T.Mesh(
      new T.CircleGeometry(0.21 - i * 0.069, 20),
      new T.MeshBasicMaterial({ color: i === 1 ? 0xffefd4 : 0xef491a, side: T.DoubleSide }),
    )
    ring.position.set(0, 1.16, 0.196 + i * 0.001)
    g.add(ring)
  }
  slab(0, 1.65, 0.182, 0.22, 0.08, 0.008, dark)
  // Bake the training mannequin into one vertex-coloured mesh, shared across all lanes.
  const pos: number[] = [],
    colors: number[] = []
  for (const child of g.children) {
    const m = child as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>,
      a = m.geometry.toNonIndexed().getAttribute('position'),
      rgb = m.material.color
    for (let i = 0; i < a.count; i++) {
      pos.push(a.getX(i) + m.position.x, a.getY(i) + m.position.y, a.getZ(i) + m.position.z)
      colors.push(rgb.r, rgb.g, rgb.b)
    }
    m.geometry.dispose()
    m.material.dispose()
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  g.clear()
  g.add(new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true })))
  return g
}
class Marks {
  holes: T.InstancedMesh
  traces: T.InstancedMesh
  index = 0
  trace = 0
  stamps: Array<{ id: number; offset: T.Vector3; matrix: T.Matrix4 } | undefined> = []
  life = Array<number>(PERF.traces).fill(0)
  constructor(scene: T.Scene) {
    this.holes = new T.InstancedMesh(
      new T.CircleGeometry(0.047, 9),
      new T.MeshBasicMaterial({
        color: 0x201a18,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      Math.max(...PERF.holes),
    )
    this.traces = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshBasicMaterial({
        color: 0xffd378,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
      PERF.traces,
    )
    for (const m of [this.holes, this.traces]) {
      m.frustumCulled = false
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      m.count = 0
      scene.add(m)
    }
  }
  clear() {
    this.trace = this.index = this.traces.count = this.holes.count = 0
    this.stamps = []
    this.life.fill(0)
  }
  mark(game: Game, shot: Shot, origin: T.Vector3) {
    const { hit } = shot
    if (shot.who.gun === 'knife') return
    const len = origin.distanceTo(hit.point)
    if (len > 0.08) {
      matrix.position.lerpVectors(origin, hit.point, 0.5)
      matrix.quaternion.setFromUnitVectors(axisZ, temp.subVectors(hit.point, origin).normalize())
      matrix.scale.set(0.011, 0.011, len)
      matrix.updateMatrix()
      this.traces.setMatrixAt(this.trace, matrix.matrix)
      this.life[this.trace] = PERF.traceLife
      this.traces.count = Math.max(this.traces.count, this.trace + 1)
      this.trace = (this.trace + 1) % PERF.traces
      this.traces.instanceMatrix.needsUpdate = true
    }
    if (hit.distance >= AIM.range || hit.id === 0 || (hit.id > 0 && !game.training)) return
    const victim = game.targets.find((b) => b.id === hit.id)
    if (hit.id > 0 && !victim) return
    const n = PERF.holes[game.settings.quality]
    this.index %= n
    matrix.position.copy(hit.point).addScaledVector(hit.normal, hit.id > 0 ? 0.008 : 0.004)
    matrix.quaternion.setFromUnitVectors(axisZ, hit.normal)
    matrix.scale.setScalar(1)
    matrix.updateMatrix()
    this.stamps[this.index] = victim
      ? { id: victim.id, offset: matrix.position.clone().sub(victim.pos), matrix: matrix.matrix.clone() }
      : undefined
    this.holes.setMatrixAt(this.index, matrix.matrix)
    this.holes.count = Math.min(n, Math.max(this.holes.count, this.index + 1))
    this.holes.instanceMatrix.needsUpdate = true
    this.index++
  }
  update(dt: number, game: Game) {
    for (let i = 0; i < this.traces.count; i++)
      if (this.life[i] > 0 && (this.life[i] -= dt) <= 0) {
        matrix.matrix.makeScale(0, 0, 0)
        this.traces.setMatrixAt(i, matrix.matrix)
        this.traces.instanceMatrix.needsUpdate = true
      }
    for (let i = 0; i < this.holes.count; i++) {
      const stamp = this.stamps[i]
      if (!stamp) continue
      const b = game.targets[stamp.id - 1]
      if (!b) continue
      stamp.matrix.setPosition(temp.copy(b.pos).add(stamp.offset))
      this.holes.setMatrixAt(i, stamp.matrix)
      this.holes.instanceMatrix.needsUpdate = true
    }
  }
}
export class View {
  scene = new T.Scene()
  ops = new Operatives(this.scene)
  effects = new UtilityView(this.scene)
  camera = new T.PerspectiveCamera(AIM.fov, 1, PERF.near, PERF.far)
  renderer: T.WebGLRenderer
  model = new ViewModel()
  marks: Marks
  dummies: T.Group[] = []
  width = 0
  height = 0
  private worlds = new Map<Arena, T.Scene>()
  private activeWorld?: T.Scene
  private environment() {
    let level = this.worlds.get(arena)
    if (level && this.activeWorld === level) return
    if (!level) {
      level = new T.Scene()
      if (arena.id === 'port') buildHarbor(level, arena.blocks)
      else buildCanyon(level, arena)
      this.worlds.set(arena, level)
    }
    if (this.activeWorld) this.scene.remove(this.activeWorld)
    this.scene.add(level)
    this.scene.background = level.background
    this.scene.fog = level.fog
    this.activeWorld = level
  }
  constructor(
    canvas: HTMLCanvasElement,
    public settings: Settings,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.autoClear = false
    this.renderer.info.autoReset = false
    this.environment()
    this.marks = new Marks(this.scene)
    const t = target()
    this.dummies = Array.from({ length: Math.max(...Object.values(arenas).map((a) => a.targets.length)) }, () => {
      const m = t.clone()
      this.scene.add(m)
      return m
    })
    this.resize()
    window.addEventListener('resize', () => this.resize())
    window.visualViewport?.addEventListener('resize', () => this.resize())
  }
  private sampleTime = 0
  private sampleFrames = 0
  private fast = 0
  get ceiling() {
    return Math.min(PERF.ratios[this.settings.quality], devicePixelRatio, 2)
  }
  private buffer(ratio: number) {
    const r = this.renderer
    r.setDrawingBufferSize(this.width, this.height, ratio)
    // Three floors the drawing buffer dimensions but rounds the viewport. Keep
    // both edges inside the actual framebuffer with fractional mobile DPRs.
    r.setViewport(0, 0, r.domElement.width / ratio, r.domElement.height / ratio)
  }
  resize() {
    const c = this.camera
    this.width = innerWidth
    this.height = innerHeight
    this.sampleTime = this.sampleFrames = this.fast = 0
    this.buffer(this.ceiling)
    c.aspect = innerWidth / innerHeight
    c.updateProjectionMatrix()
  }
  // Lower only the 3D buffer, not CSS touch coordinates or text. Use separate
  // down/up thresholds so intermittent slow frames do not cause resize churn.
  adapt(dt: number) {
    if (dt <= 0) return
    this.sampleFrames++
    this.sampleTime += dt
    if (this.sampleTime < PERF.resizeCooldown) return
    const avg = this.sampleTime / this.sampleFrames,
      r = this.renderer.getPixelRatio(),
      max = this.ceiling
    this.sampleTime = this.sampleFrames = 0
    this.fast = avg < 1 / 58 ? this.fast + 1 : 0
    const next =
      avg > PERF.frameBudget
        ? Math.max(Math.min(PERF.floorRatio, max), r * 0.84)
        : this.fast >= 3
          ? Math.min(max, r + 0.1)
          : r
    if (Math.abs(next - r) > 0.015) {
      this.fast = 0
      this.buffer(next)
    }
  }
  shot(game: Game, s: Shot) {
    const m = this.model.muzzle
    const from = s.who === game.player ? new T.Vector3(m.x, m.y, 0.87).unproject(this.camera) : s.start
    this.marks.mark(game, s, from)
  }
  render(game: Game, dt: number, menu = false, alpha = 1) {
    const { camera: c, renderer: r } = this,
      p = game.player
    this.environment()
    r.info.reset()
    r.clear()
    this.dummies.forEach((m, i) => {
      m.visible = game.training && !menu && !!game.targets[i]
      if (m.visible) m.position.copy(game.targets[i].pos)
    })
    this.ops.update(!menu && !game.training ? game.targets : [], game.time)
    if (menu) this.effects.clear()
    else {
      const u = game.utility
      if (u.aiming) u.plan(p)
      this.effects.update(u.flying, u.clouds, u.preview, dt)
    }
    this.marks.update(dt, game)
    this.marks.holes.visible = !menu
    this.marks.traces.visible = !menu
    const death = clamp(p.deadTime / 0.72),
      walk = p.gait * this.settings.bob * (1 - (1 - MOTION.adsBob) * p.ads)
    if (menu) {
      c.position.set(...arena.menuEye)
      c.lookAt(...arena.menuLook)
      c.fov = 54
    } else {
      p.origin(c.position)
      // Interpolate only position. Rotation follows the latest display-frame input.
      if (!game.endAt && p.lastShot > PERF.step && c.position.distanceToSquared(game.previousEye) < 0.12)
        c.position.lerp(game.previousEye, 1 - clamp(alpha))
      c.position.y +=
        walk * 0.022 * Math.sin(p.stride * 2.7) - death * 1.05 - p.landing * MOTION.land * this.settings.bob
      c.rotation.set(p.pitch + p.kickY - death * 0.24, -p.yaw - p.kickX, death * 1.24, 'YXZ')
      c.fov = p.fov
    }
    c.updateProjectionMatrix()
    r.render(this.scene, c)
    if (!menu)
      this.model.render(r, c.aspect, {
        weapon: p.gun,
        dt,
        time: game.time,
        walk,
        ads: p.ads,
        reload: p.reload ? 1 - p.reload / p.spec.reload : 0,
        equip: 1 - p.equip / AIM.swap,
        shot: p.lastShot,
        death,
        scoped: p.gun === 'sniper' && p.ads > 0.8,
      })
  }
}
