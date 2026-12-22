import * as THREE from 'three'
import { PORT, type Block } from '../config/port'

// The sky, baked shadows and dynamic characters all use this bearing.
export const SUN = new THREE.Vector3(-0.415, 0.28, -1).normalize()
export type Point = [number, number, number]
export type Ink = number | THREE.Color
export type UV = [number, number, number, number]

export function randomStream(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function tint(ink: Ink, value: number) {
  return new THREE.Color(ink).multiplyScalar(value)
}

// Linear RGB. Warm rims, cool faces, and contact falloff are baked into the mesh
// rather than evaluating lighting per fragment or rendering a shadow map.
const palette = [
  new THREE.Color(0.59, 0.76, 0.98),
  new THREE.Color(1.26, 1.02, 0.82),
  new THREE.Color(1.5, 1.27, 1.02),
  new THREE.Color(0.32, 0.43, 0.61),
  new THREE.Color(0.68, 0.78, 0.98),
  new THREE.Color(1.55, 1.09, 0.75),
]

export function lit(ink: Ink, side: number) {
  return new THREE.Color(ink).multiply(palette[side])
}

/** One indexed, flat-shaded mesh per material, including oblique beams. */
export class Batch {
  private readonly positions: number[] = []
  private readonly colors: number[] = []
  private readonly indices: number[] = []
  private readonly uvs: number[] = []

  quad(a: Point, b: Point, c: Point, d: Point, ink: Ink, foot = 1, uv?: UV) {
    const n = this.positions.length / 3
    this.positions.push(...a, ...b, ...c, ...d)
    const { r, g, b: blue } = typeof ink === 'number' ? new THREE.Color(ink) : ink
    this.colors.push(r * foot, g * foot, blue * foot, r * foot, g * foot, blue * foot, r, g, blue, r, g, blue)
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
    if (uv) {
      const [x, y, u, v] = uv
      this.uvs.push(x, y, u, y, u, v, x, v)
    }
  }

  tri(a: Point, b: Point, c: Point, ink: Ink) {
    const n = this.positions.length / 3
    this.positions.push(...a, ...b, ...c)
    const { r, g, b: blue } = typeof ink === 'number' ? new THREE.Color(ink) : ink
    this.colors.push(r, g, blue, r, g, blue, r, g, blue)
    this.indices.push(n, n + 1, n + 2)
  }

  /** Coordinates here are the centre on all three axes. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, ink: Ink, foot = 0.83) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2
    const f = z + d / 2,
      k = z - d / 2
    this.quad([r, b, f], [r, b, k], [r, t, k], [r, t, f], lit(ink, 0), foot)
    this.quad([l, b, k], [l, b, f], [l, t, f], [l, t, k], lit(ink, 1), foot)
    this.quad([l, t, f], [r, t, f], [r, t, k], [l, t, k], lit(ink, 2))
    if (b > 0.01) this.quad([l, b, k], [r, b, k], [r, b, f], [l, b, f], lit(ink, 3))
    this.quad([l, b, f], [r, b, f], [r, t, f], [l, t, f], lit(ink, 4), foot)
    this.quad([r, b, k], [l, b, k], [l, t, k], [r, t, k], lit(ink, 5), foot)
  }

  beam(a: Point, b: Point, width: number, ink: Ink, depth = width) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize()
    const u = new THREE.Vector3(0, 1, 0)
    if (Math.abs(axis.y) > 0.99) u.set(1, 0, 0)
    u.cross(axis)
      .normalize()
      .multiplyScalar(width / 2)
    const v = new THREE.Vector3()
      .crossVectors(axis, u)
      .normalize()
      .multiplyScalar(depth / 2)
    const edge = (p: Point, s: number, t: number): Point => [
      p[0] + s * u.x + t * v.x,
      p[1] + s * u.y + t * v.y,
      p[2] + s * u.z + t * v.z,
    ]
    const corners = (p: Point) => [edge(p, -1, -1), edge(p, 1, -1), edge(p, 1, 1), edge(p, -1, 1)]
    const start = corners(a),
      end = corners(b)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(start[i], start[j], end[j], end[i], tint(ink, [0.52, 0.8, 1.22, 0.93][i]))
    }
    this.quad(start[3], start[2], start[1], start[0], ink)
    this.quad(end[0], end[1], end[2], end[3], ink)
  }

  addTo(scene: THREE.Scene, name: string, options: THREE.MeshBasicMaterialParameters = {}) {
    if (!this.indices.length) return
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    if (this.uvs.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geo.setIndex(this.indices)
    geo.computeBoundingSphere()
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, ...options }))
    mesh.name = name
    scene.add(mesh)
    return mesh
  }
}

export function dusk(scene: THREE.Scene) {
  scene.fog = new THREE.FogExp2(0xf2ad9b, 0.0095)
  scene.background = new THREE.Color(0xfab08a)
  const sun = new THREE.DirectionalLight(0xffbc85, 2.55)
  sun.position.copy(SUN).multiplyScalar(80)
  const fill = new THREE.DirectionalLight(0x9edbff, 0.82)
  fill.position.set(6, 4, 8)
  scene.add(sun, fill, new THREE.HemisphereLight(0xd4e9ff, 0x9191b0, 1.94))

  // A camera-centred dome at the far plane: no parallax on the solar disc.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 18),
    new THREE.ShaderMaterial({
      uniforms: { sun: { value: SUN } },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }`,
      fragmentShader: `
      uniform vec3 sun;
      varying vec3 direction;
      void main() {
        vec3 ray = normalize(direction);
        float h = max(0., ray.y);
        float r = distance(ray, sun);
        vec3 col = mix(vec3(1., .516, .259), vec3(.88, .288, .283), smoothstep(.015,.29,h));
        col = mix(col, vec3(.194,.188,.355), smoothstep(.22,.57,h));
        col = mix(col, vec3(.032,.091,.218), smoothstep(.47,.92,h));
        col += vec3(.34,.121,.029) * max(0., 1. - 1.5 * r);
        col += vec3(1.25,.41,.091) / (1. + 145. * r * r);
        col = mix(col, vec3(1.5,1.4,.86), 1. - smoothstep(.044,.047,r));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = 99 // fill only sky pixels after opaque batches
  sky.name = 'Harbor / apricot afterglow'
  scene.add(sky)
}

function texture(canvas: HTMLCanvasElement) {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Shared cut-out atlas: all text and hazard placards use a single draw. */
export class Stencils {
  private readonly sheet?: CanvasRenderingContext2D
  private readonly tiles = new Map<string, UV>()
  private readonly faces = new Batch()

  constructor() {
    if (typeof document === 'undefined') return
    const paper = document.createElement('canvas')
    paper.width = paper.height = 1024
    this.sheet = paper.getContext('2d') ?? undefined
  }

  private tile(id: string) {
    const existing = this.tiles.get(id)
    if (existing) return existing
    const ctx = this.sheet!
    const index = this.tiles.size,
      x = (index % 4) * 256,
      y = Math.floor(index / 4) * 128
    const uv: UV = [(x + 4) / 1024, 1 - (y + 124) / 1024, (x + 252) / 1024, 1 - (y + 4) / 1024]
    this.tiles.set(id, uv)
    ctx.save()
    ctx.translate(x + 4, y + 4)
    ctx.beginPath()
    ctx.rect(0, 0, 248, 120)
    ctx.clip?.()
    const paper = '#fff2d3',
      gold = '#ffbc42',
      dark = '#172839'
    function text(value: string, u: number, v: number, w: number, h: number, color = paper) {
      ctx.fillStyle = color
      ctx.font = '900 100px Arial, sans-serif'
      const bounds = ctx.measureText(value)
      ctx.save()
      ctx.translate(u, v + h)
      ctx.scale(w / Math.max(1, bounds.width), h / (bounds.actualBoundingBoxAscent || 72))
      ctx.fillText(value, 0, 0)
      ctx.restore()
    }
    if (id === 'hazard') {
      ctx.fillStyle = gold
      ctx.fillRect(0, 0, 248, 120)
      ctx.fillStyle = dark
      for (let i = -1; i < 6; i++) {
        const a = i * 62
        ctx.beginPath()
        ctx.moveTo(a, 0)
        ctx.lineTo(a + 31, 0)
        ctx.lineTo(a + 84, 120)
        ctx.lineTo(a + 53, 120)
        ctx.fill()
      }
    } else if (id === 'danger') {
      ctx.fillStyle = gold
      ctx.beginPath()
      ctx.moveTo(124, 0)
      ctx.lineTo(245, 116)
      ctx.lineTo(3, 116)
      ctx.fill()
      text('!', 107, 34, 34, 68, dark)
    } else if (id === 'freight') {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i === 0 ? gold : paper
        const dx = i * 27
        ctx.beginPath()
        ctx.moveTo(dx, 82)
        ctx.lineTo(dx + 22, 26)
        ctx.lineTo(dx + 43, 26)
        ctx.lineTo(dx + 21, 82)
        ctx.fill()
      }
      text('KAI', 104, 25, 142, 58)
      text('INTERMODAL', 5, 93, 236, 18)
    } else if (id.startsWith('#')) {
      ctx.fillStyle = '#182f42'
      ctx.fillRect(0, 0, 248, 120)
      text('KAIU  ' + id.slice(1) + '  4', 11, 9, 228, 30)
      text('MAX. GROSS', 12, 54, 102, 16)
      text('30 480 KG', 133, 54, 102, 16)
      text('22G1', 12, 84, 70, 24, gold)
      for (let i = 0; i < 30; i++) ctx.fillRect(102 + i * 4.4, 84, 1 + (i % 3), 24)
    } else if (id.startsWith(':')) {
      text(id.slice(1), 4, 3, 239, 112)
      ctx.clearRect(0, 53, 248, 5)
    } else {
      ctx.fillStyle = dark
      ctx.fillRect(0, 0, 248, 120)
      ctx.fillStyle = gold
      ctx.fillRect(0, 0, 13, 120)
      text(id, 26, 17, 206, 60)
      text('ZERO  /  PORT', 29, 88, 202, 18, gold)
    }
    ctx.restore()
    return uv
  }

  mark(id: string, a: Point, b: Point, c: Point, d: Point, color: Ink = 0xffffff) {
    if (this.sheet) this.faces.quad(a, b, c, d, color, 1, this.tile(id))
  }

  addTo(scene: THREE.Scene) {
    if (this.sheet)
      this.faces.addTo(scene, 'Harbor / enamel & stencils', {
        map: texture(this.sheet.canvas),
        alphaTest: 0.36,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
  }
}

/** Bake lane paint, tarmac, contact shadows and long oblique silhouettes once. */
export function apron(scene: THREE.Scene, blocks: readonly Block[]) {
  const { width, depth, crane } = PORT
  const floor = new THREE.PlaneGeometry(width, depth)
  floor.rotateX(-Math.PI / 2)
  const material = new THREE.MeshBasicMaterial({ color: 0x73717a })
  const mesh = new THREE.Mesh(floor, material)
  mesh.name = 'Harbor / quay pavement'
  scene.add(mesh)
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  const scale = 32
  canvas.width = width * scale
  canvas.height = depth * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const rng = randomStream(814)
  ctx.scale(scale, scale)
  ctx.translate(width / 2, depth / 2)
  const rect = (x: number, z: number, w: number, d: number, ink: string) => {
    ctx.fillStyle = ink
    ctx.fillRect(x - w / 2, z - d / 2, w, d)
  }
  const yellow = '#e6af62',
    white = '#ddd1b8',
    line = '#383743'
  rect(0, 0, width, depth, '#918484')
  for (let i = -5; i <= 4; i++)
    for (let j = -6; j <= 5; j++) {
      const x = i * 5,
        z = j * 5
      rect(x + 2.5, z + 2.5, 5, 5, `rgba(48,41,56,${rng() * 0.15})`)
      ctx.strokeStyle = '#3f374652'
      ctx.lineWidth = 0.04
      ctx.strokeRect(x, z, 5, 5)
      rect(x + 0.05, z + 2.5, 0.035, 5, '#f2d8ca40')
      if (rng() > 0.8) {
        ctx.strokeStyle = '#342b3445'
        ctx.lineWidth = 0.041
        ctx.beginPath()
        ctx.moveTo(x, z + 2)
        for (let k = 1; k < 8; k++) ctx.lineTo(x + k * 0.26, z + 2 + (rng() - 0.5) * 0.57 + k / 6)
        ctx.stroke()
      }
    }
  for (let i = 0; i < 390; i++) {
    const x = rng() * width - width / 2,
      z = rng() * depth - depth / 2
    rect(x, z, 0.1 + rng() * 2, 0.12 + rng() * 1.4, '#372b3d0d')
    if (i % 10 === 0) {
      rect(x, z, 0.88, 0.36, line)
      for (let j = -4; j <= 4; j++) rect(x + j * 0.09, z, 0.043, 0.275, '#928389')
    }
  }
  // Loading bays follow each route. Keep the centre lane clear around targets.
  for (const sign of [-1, 1]) {
    rect(sign * 3.15, 0, 0.115, 59, yellow)
    for (let z = -28; z < 30; z += 3) rect(sign * 2.92, z, 0.085, 1.25, white)
    const rail = (sign * crane.width) / 2
    rect(rail, 0, 0.37, 60, '#484350')
    rect(rail, 0, 0.15, 60, '#bfb2a7')
    for (let z = -29; z < 30; z++) rect(rail - 0.12, z, 0.051, 0.064, white)
    for (const z of [-19, 19]) {
      rect(sign * 4.65, z, 2.45, 0.14, yellow)
      rect(sign * 4.65, z - 0.28, 2.45, 0.064, yellow)
    }
    for (let z = -25; z < 30; z += 5) rect(-13.5, z, 16, 0.068, white)
    for (const z of [-16, 16]) {
      rect(14.75, z, 5.5, 0.7, '#373746')
      for (let i = -5; i <= 5; i++) {
        ctx.save()
        ctx.translate(14.75 + i * 0.46, z)
        ctx.rotate(0.46)
        rect(0, 0, 0.22, 0.74, yellow)
        ctx.restore()
      }
    }
  }
  rect(11.18, 0, 0.1, 31, yellow)
  rect(15.75, 0, 0.1, 31, yellow)
  for (const z of [-24, -12, 12, 22]) {
    ctx.save()
    ctx.translate(0, z)
    if (z < 0) ctx.rotate(Math.PI)
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.translate(s * 0.44, 0)
      ctx.rotate(s * 0.51)
      rect(0, 0, 1.16, 0.2, white)
      rect(0, 0.53, 1.16, 0.1, white)
      ctx.restore()
    }
    ctx.restore()
  }
  ctx.save()
  ctx.translate(0, crane.z)
  ctx.strokeStyle = yellow
  ctx.lineWidth = 0.1
  ctx.beginPath()
  ctx.arc(0, 0, 2.46, 0, 2 * Math.PI)
  ctx.stroke()
  for (let i = 0; i < 32; i++) {
    rect(0, 2.25, 0.06, i % 4 === 0 ? 0.26 : 0.13, white)
    ctx.rotate(Math.PI / 16)
  }
  ctx.fillStyle = white
  ctx.font = 'bold 2.8px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('B', 0, 1)
  ctx.restore()
  // Fine low-contrast aggregate. Reuse a small tile instead of walking the full bitmap.
  const grain = document.createElement('canvas')
  grain.width = grain.height = 192
  const g = grain.getContext('2d')!
  if (
    typeof g?.createImageData === 'function' &&
    typeof g.putImageData === 'function' &&
    typeof ctx.createPattern === 'function' &&
    typeof ctx.resetTransform === 'function'
  ) {
    const pixels = g.createImageData(192, 192)
    for (let k = 0; k < pixels.data.length; k += 4) {
      const c = rng() < 0.6 ? 22 : 240
      pixels.data[k] = c
      pixels.data[k + 1] = c
      pixels.data[k + 2] = c
      pixels.data[k + 3] = rng() * 28
    }
    g.putImageData(pixels, 0, 0)
    ctx.save()
    ctx.resetTransform()
    ctx.fillStyle = ctx.createPattern(grain, 'repeat')!
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
  }

  // All projected polygons wind in the same direction and share one fill. This
  // keeps overlapping cast shadows from adding up to black at stacked boxes.
  ctx.beginPath()
  const cast = (x: number, z: number, w: number, d: number, bottom: number, top: number) => {
    const dx = -SUN.x / SUN.y,
      dz = -SUN.z / SUN.y
    const l = x - w / 2,
      r = x + w / 2,
      n = z - d / 2,
      s = z + d / 2
    ctx.moveTo(l + dx * bottom, n + dz * bottom)
    ctx.lineTo(r + dx * bottom, n + dz * bottom)
    ctx.lineTo(r + dx * top, n + dz * top)
    ctx.lineTo(r + dx * top, s + dz * top)
    ctx.lineTo(l + dx * top, s + dz * top)
    ctx.lineTo(l + dx * bottom, s + dz * bottom)
    ctx.closePath()
  }
  for (const b of blocks) cast(b.x, b.z, b.w, b.d, b.y, b.y + b.h)
  for (const s of [-1, 1])
    cast(crane.x, crane.z + (s * crane.depth) / 2, crane.width + 3, 0.84, crane.height, crane.height + 1.16)
  ctx.rect(8, -16, 14.5, 32)
  ctx.fillStyle = 'rgba(19,43,73,.52)'
  ctx.fill()
  for (const b of blocks) {
    if (b.kind === 'deck') rect(b.x, b.z, b.w, b.d, '#0c23415e')
    if (b.y > 0.01 || b.kind === 'ramp') continue
    for (const margin of [0.48, 0.24, 0.09]) rect(b.x, b.z, b.w + margin, b.d + margin, '#14283d32')
  }
  if (typeof ctx.createRadialGradient === 'function')
    for (const z of [-11, 0, 11]) {
      const pool = ctx.createRadialGradient(12.4, z, 0, 12.4, z, 4.8)
      pool.addColorStop(0, '#8bf1f54a')
      pool.addColorStop(1, '#69dafe00')
      ctx.fillStyle = pool
      ctx.fillRect(8, z - 5, 9.3, 10)
    }
  material.map = texture(canvas)
  material.color.set(0xffffff)
}
