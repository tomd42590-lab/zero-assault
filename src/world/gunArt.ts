import * as THREE from 'three'

export type Weapon = 'knife' | 'pistol' | 'smg' | 'rifle' | 'sniper'
type V = [number, number, number]
type XY = [number, number]
type Axis = 'x' | 'y' | 'z'

// Centimetres. The trigger is the origin, +Y is up and the bore points along -Z.
// Colours are sRGB paint chips; vertex data itself is linear.
const ink = 0x101927,
  rubber = 0x192638,
  navy = 0x263d57,
  blue = 0x36546e
const iron = 0x465568,
  steel = 0x778a9b,
  edge = 0xa3b6bf,
  bone = 0xe8e3cd
const orange = 0xff6624,
  ember = 0xba3d1b,
  mint = 0x72ffe0,
  teal = 0x197e80

/** Stamp flat facets straight into a single indexed buffer per moving part. */
class Part {
  private readonly positions: number[] = []
  private readonly colors: number[] = []
  private readonly indices: number[] = []
  private readonly color = new THREE.Color()

  face(points: V[], paint: number, light = 1) {
    const start = this.positions.length / 3
    const c = this.color.setHex(paint).multiplyScalar(light)
    for (const p of points) {
      this.positions.push(...p)
      this.colors.push(c.r, c.g, c.b)
    }
    for (let i = 2; i < points.length; i++) this.indices.push(start, start + i - 1, start + i)
  }

  // Loops are CCW as seen from the last end. Separate vertices keep crisp normals.
  bridge(a: V[], b: V[], paint: number, alternate?: number) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      this.face([a[i], a[j], b[j], b[i]], i % 2 ? (alternate ?? paint) : paint)
    }
  }

  private solid(a: V[], b: V[], paint: number, bevel?: number) {
    this.bridge(a, b, paint, bevel)
    this.face(a.reverse(), paint, 0.91)
    this.face(b, paint)
  }

  // A clipped rectangle along the bore; optional pitch gives slanted plates or grips.
  box(
    paint: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    bevel = 0,
    pitch = 0,
    trim?: number,
  ) {
    const a = w / 2,
      b = h / 2,
      r = Math.min(a * 0.95, b * 0.95, bevel)
    const path: XY[] =
      r > 0
        ? [
            [-a + r, -b],
            [a - r, -b],
            [a, -b + r],
            [a, b - r],
            [a - r, b],
            [-a + r, b],
            [-a, b - r],
            [-a, -b + r],
          ]
        : [
            [-a, -b],
            [a, -b],
            [a, b],
            [-a, b],
          ]
    const cos = Math.cos(pitch),
      sin = Math.sin(pitch)
    const loop = (s: number) => path.map(([u, v]): V => [x + u, y + v * cos - s * sin, z + v * sin + s * cos])
    this.solid(loop(-d / 2), loop(d / 2), paint, trim)
  }

  /** Faceted turned part; all three permutations preserve winding. */
  drum(
    paint: number,
    x: number,
    y: number,
    z: number,
    r: number,
    d: number,
    axis: Axis = 'z',
    sides = 10,
    rearRadius = r,
  ) {
    const loop = (s: number, radius: number) =>
      Array.from({ length: sides }, (_, i): V => {
        const angle = ((i + 0.5) * Math.PI * 2) / sides
        const u = radius * Math.cos(angle),
          v = radius * Math.sin(angle)
        if (axis === 'x') return [x + s, y + u, z + v]
        if (axis === 'y') return [x + v, y + s, z + u]
        return [x + u, y + v, z + s]
      })
    this.solid(loop(-d / 2, r), loop(d / 2, rearRadius), paint)
  }

  // Flush graphics on the visible left side, in (distance toward stock, height).
  decal(paint: number, x: number, z: number, y: number, w: number, h: number, rake = 0) {
    this.face(
      [
        [x, y, z],
        [x, y, z + w],
        [x, y + h, z + w + rake],
        [x, y + h, z + rake],
      ],
      paint,
    )
  }

  mesh(name: string, material: THREE.Material) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = false
    return mesh
  }
}

function pin(m: Part, x: number, y: number, z: number, r = 0.36) {
  m.drum(ink, x, y, z, r, 0.14, 'x', 8)
  m.drum(steel, x - 0.08, y, z, r * 0.66, 0.08, 'x', 6)
  m.drum(rubber, x - 0.13, y, z, r * 0.33, 0.04, 'x', 6)
}

// Split chevron unit mark, repeated on the slide, optic and glove.
function mark(m: Part, x: number, y: number, z: number, s: number, color = bone) {
  m.decal(color, x, z, y, s * 0.62, s, -s * 0.64)
  m.decal(color, x, z + s * 0.93, y, s * 0.62, s, -s * 0.64)
  m.decal(orange, x, z + s * 1.8, y, s * 0.28, s * 0.44, -s * 0.28)
}

function rail(m: Part, y: number, front: number, back: number) {
  m.box(ink, 0, y, (front + back) / 2, 2.4, 0.46, back - front, 0.15)
  for (let z = front + 0.42; z < back - 0.28; z += 1.18) {
    m.box(iron, 0, y + 0.29, z, 2.7, 0.4, 0.79, 0.1)
  }
}

function grip(m: Part, pistol: boolean) {
  const slope = pistol ? -0.18 : -0.28
  m.box(rubber, 0, -5.2, 1.6, 3.25, 10.7, 4.55, 0.64, slope, iron)
  m.box(ink, 0, -4.1, 1, 3.42, 6.9, 4.32, 0.6, slope)
  m.box(navy, 0, -1.6, -2.74, 1.1, 0.58, 5.0, 0.2)
  m.box(blue, 0, -0.18, -4.87, 1.1, 3.36, 0.63, 0.21, 0.18)
  m.box(orange, 0, 0, -2.23, 0.68, 2.08, 0.66, 0.18, -0.35)
  if (!pistol) m.box(iron, 0, -10.22, 3.1, 3.62, 1.25, 4.87, 0.4, slope)
}

function openSight(m: Part, y: number, front: number, back: number, compact: boolean) {
  const spread = compact ? 0.92 : 1.23
  // Bright rear dots frame an unobstructed notch. The front blade is further downrange.
  m.box(ink, 0, y - 1.35, back, spread * 2 + 1.1, 1.25, 1.58, 0.17)
  for (const side of [-1, 1]) {
    m.box(rubber, side * spread, y - 0.62, back, 0.98, 1.25, 1.6, 0.2, 0, iron)
    m.drum(mint, side * spread, y - 0.48, back + 0.82, 0.215, 0.09, 'z', 8)
  }
  m.box(ink, 0, y - 1.29, front, 2.48, 1.48, 1.92, 0.24)
  m.box(steel, 0, y - 0.61, front, 0.48, 1.26, 1.09, 0.08)
  m.box(orange, 0, y - 0.17, front + 0.26, 0.33, 0.48, 0.62)
  if (!compact) {
    for (const s of [-1, 1]) m.box(iron, s * 1.04, y - 0.84, front, 0.24, 1.37, 1.38, 0.08)
  }
}

function hummingbird(frame: Part, slide: Part, mag: Part) {
  grip(frame, true)
  frame.box(navy, 0, 1.25, -6.55, 3.55, 2.48, 19.6, 0.63, 0, blue)
  frame.box(ink, 0, 1.0, -10.6, 3.83, 1.49, 10.65, 0.38)
  for (let i = 0; i < 4; i++) frame.box(iron, 0, 0.32, -14.9 + i * 1.54, 3.28, 0.44, 1.0)
  frame.box(orange, -1.79, 1.6, -1.34, 0.31, 0.48, 3.5, 0.08, -0.06)
  pin(frame, -1.8, 1.23, 1.43)
  frame.drum(iron, 0, 3.56, -11.58, 1.0, 13.68)
  frame.drum(ink, 0, 3.56, -17.76, 1.18, 1.58)
  frame.drum(orange, 0, 3.56, -18.25, 1.21, 0.27)
  slide.box(blue, 0, 3.65, -7.2, 3.86, 3.51, 20.28, 0.6, 0, steel)
  slide.box(rubber, 0, 3.83, -6.9, 3.94, 2.28, 19.1, 0.26)
  slide.box(bone, 0, 4.51, -10.95, 4.04, 1.87, 12.61, 0.27, 0, edge)
  slide.box(iron, 0, 5.37, -6, 2.83, 0.32, 15.27, 0.1)
  slide.box(ink, 0, 5.55, -5.82, 2.28, 0.16, 4.55, 0.05)
  slide.box(steel, 0.14, 5.65, -5.85, 1.81, 0.13, 3.97)
  for (let i = 0; i < 6; i++) {
    slide.box(i === 0 ? orange : iron, 0, 3.86, -2.85 + i * 0.83, 4.07, 1.93, 0.39, 0.1, -0.32)
  }
  for (let i = 0; i < 3; i++) slide.decal(ink, -2.03, -16 + i * 1.34, 3.91, 0.82, 1.18, -0.38)
  slide.decal(orange, -2.04, -12.2, 3.91, 3.8, 1.2, -0.4)
  mark(slide, -2.04, 4.0, -7.95, 1.0, navy)
  slide.box(ink, 0, 3.59, 3.01, 2.88, 2.49, 0.38, 0.34)
  slide.box(orange, 0, 3.57, 3.22, 1.27, 0.31, 0.09)
  openSight(slide, 6.58, -15.25, 1.63, true)
  mag.box(iron, 0, -9.6, 2.43, 2.86, 8.8, 3.75, 0.38, -0.18)
  mag.box(orange, 0, -11, 2.69, 3.58, 1.35, 4.85, 0.38, -0.18)
  mag.box(rubber, 0, -11.56, 2.78, 3.6, 0.74, 4.89, 0.28, -0.18)
}

function magazine(m: Part, z: number, w: number, d: number, h: number, slope: number) {
  // A slightly raked, stepped box with exposed witness windows and a rubber pull shoe.
  const mid = z - h * 0.5 * Math.sin(slope)
  const at = (dist: number) => mid - (dist - h * 0.5) * Math.sin(slope)
  m.box(rubber, 0, -h / 2, mid, w, h, d, 0.46, slope, iron)
  m.box(navy, 0, -h * 0.6, at(h * 0.6), w + 0.12, h * 0.58, d + 0.12, 0.46, slope, blue)
  for (const side of [-1, 1]) {
    m.box(ink, -w * 0.5 - 0.1, -h * 0.61, at(h * 0.61) + side * d * 0.24, 0.16, h * 0.48, 0.73, 0.06, slope)
  }
  for (let i = 0; i < 3; i++) {
    const dist = h * (0.47 + i * 0.12)
    m.box(i === 2 ? orange : steel, -w * 0.5 - 0.2, -dist, at(dist) - d * 0.24, 0.09, 0.73, 0.42, 0, slope)
  }
  m.box(orange, 0, 1.56 - h, at(h - 1.56), w + 0.23, 0.8, d + 0.24, 0.22, slope)
  m.box(ink, 0, 0.5 - h, at(h - 0.5), w + 0.5, 1.68, d + 0.53, 0.42, slope, iron)
}

function brake(m: Part, end: number, length: number, radius: number) {
  m.drum(ink, 0, 3, end + length / 2, radius, length, 'z', 12)
  m.drum(steel, 0, 3, end + length - 0.78, radius * 1.07, 1.57, 'z', 12)
  m.drum(orange, 0, 3, end + length - 1.91, radius * 1.023, 0.5, 'z', 12)
  m.drum(iron, 0, 3, end + 0.36, radius * 1.09, 0.71, 'z', 12)
  for (let i = 0; i < 3; i++) {
    m.box(iron, 0, 3, end + 1.35 + (i * (length - 4)) / 3, radius * 1.98, 0.83, 0.57, 0.11, 0.21)
  }
}

function viper(m: Part, bolt: Part, mag: Part) {
  grip(m, false)
  // Skeletal twin strut stock and a shrouded, very short angled fore-end.
  for (const side of [-1, 1]) m.drum(steel, side * 1.48, 1.65, 7.8, 0.55, 9.2, 'z', 8)
  m.box(navy, 0, 1.35, 5.52, 4.84, 5.5, 4.32, 0.8, 0, iron)
  m.box(rubber, 0, 1.47, 9.12, 4.52, 3.67, 4.8, 0.72)
  m.box(ink, 0, 2.8, -10.2, 5.68, 6.88, 28.86, 1.14, 0, iron)
  m.box(blue, 0, 4.03, -10.06, 5.89, 4.6, 29.69, 0.82, 0, steel)
  m.box(navy, 0, 1.0, -8.42, 5.91, 3.94, 19.66, 0.72)
  m.box(orange, 0, 3.55, -21.63, 6.03, 4.41, 8.13, 0.76, 0, ember)
  m.box(ink, 0, 0.42, -21.55, 4.74, 3.7, 8, 0.8)
  m.box(iron, 0, -1.82, -17.65, 3.21, 3.33, 2.48, 0.38, 0.28)
  for (let i = 0; i < 4; i++) m.decal(ink, -3.03, -24.13 + i * 1.61, 2.64, 0.97, 1.88, -0.81)
  m.box(ink, -2.94, 4.26, -7.82, 0.14, 1.31, 13.61, 0.06)
  bolt.box(steel, -3.16, 4.27, -9.15, 0.58, 0.91, 9.3, 0.13)
  bolt.box(rubber, -3.9, 4.31, -12.19, 1.67, 1.07, 2.4, 0.16)
  bolt.box(mint, -4.76, 4.31, -12.52, 0.09, 0.52, 0.61)
  m.box(bone, 0, 3.14, 1.84, 6.08, 5.43, 4.14, 0.94, 0, edge)
  mark(m, -3.06, 2.26, 0.93, 1.27, ink)
  pin(m, -2.94, 1.31, -4.15)
  m.box(ink, 0, -0.47, -9.23, 4.83, 4.23, 6.4, 0.78, 0.12)
  magazine(mag, -9.23, 3.58, 5.21, 17.9, 0.13)
  m.drum(iron, 0, 3, -27.95, 1.58, 5.92)
  brake(m, -35.4, 8.74, 2.18)
  rail(m, 6.43, -24, 3.44)
  openSight(m, 8.17, -23.4, 2.11, false)
}

function falcon(m: Part, bolt: Part, mag: Part) {
  grip(m, false)
  m.drum(ink, 0, 2.55, 7.78, 2.52, 9.7, 'z', 10)
  m.box(navy, 0, 2.14, 10.77, 5.24, 5.48, 6.47, 1.05, 0, blue)
  m.box(rubber, 0, 4.34, 10.64, 4.86, 1.56, 6.76, 0.6)
  m.box(orange, 0, 3.13, 7.7, 5.33, 3.96, 0.65, 0.54)
  m.box(navy, 0, 1.14, -5.37, 5.73, 4.11, 21.9, 0.64, 0, iron)
  m.box(blue, 0, 3.8, -5.0, 6.19, 5.62, 23.41, 1.13, 0, steel)
  m.box(iron, 0, 5.42, -4.98, 5.34, 2.66, 24.14, 0.69)
  m.box(ink, -3.07, 3.98, -7.28, 0.15, 1.63, 15.86, 0.04)
  bolt.box(steel, -3.19, 3.95, -8.41, 0.3, 1.06, 11.38, 0.08)
  bolt.box(ink, -3.42, 4.09, -10.81, 0.57, 1.19, 4.47, 0.21)
  bolt.box(orange, -4.05, 4.08, -11.8, 1.85, 1.28, 1.79, 0.2)
  m.box(bone, 0, 3.49, 2.64, 6.32, 4.77, 6.09, 0.81, 0, edge)
  m.box(ink, 0, 3.47, 5.95, 6.51, 5.27, 1.11, 0.72)
  mark(m, -3.18, 2.38, 1.15, 1.68, navy)
  m.decal(orange, -3.12, -14.11, 1.79, 6.6, 0.54, -0.39)
  for (const z of [-14.53, -2.47, 4.56]) pin(m, -3.14, 1.78, z)
  m.box(orange, -3.07, 1.6, -0.21, 0.45, 0.72, 3.04, 0.12, -0.22)
  m.box(iron, 0, -0.69, -10.2, 5.45, 4.89, 10.32, 0.73, 0.15)
  m.box(rubber, 0, -2.49, -10.5, 5.63, 1.53, 10.45, 0.47, 0.15)
  magazine(mag, -10.15, 4.23, 8.71, 15.0, 0.24)
  // Split handguard shell over a dark heat shield; deeply recessed angled vent slots.
  m.box(ink, 0, 3, -30.55, 5.1, 6.78, 28.97, 1.12)
  m.box(navy, 0, 3.1, -31.37, 5.73, 6.94, 26.73, 1.24, 0, blue)
  m.box(orange, 0, 3.1, -18, 5.93, 7.01, 3.37, 1.26, 0, ember)
  m.box(iron, 0, 3.0, -44.44, 5.89, 6.94, 2.63, 1.12)
  for (let i = 0; i < 8; i++) {
    const z = -41.66 + 2.95 * i
    m.decal(ink, -2.89, z, 3.27, 2, 1.77, -0.85)
    m.decal(steel, -2.91, z, 3.19, 2, 0.15, -0.07)
    m.decal(rubber, -2.89, z, 1.11, 2.0, 0.83, -0.44)
  }
  m.box(iron, 0, 0.0, -31.13, 4.76, 1.48, 20.66, 0.56)
  m.drum(steel, 0, 3, -50.01, 1.42, 11.4, 'z', 10)
  m.drum(rubber, 0, 3, -46.4, 1.88, 2.48)
  brake(m, -59.88, 7.27, 1.95)
  rail(m, 6.81, -44.75, 6.62)
  openSight(m, 8.84, -43.52, 4.86, false)
  m.box(ink, 0, 4.49, 6.67, 6.77, 1.12, 1.26, 0.37)
  for (const s of [-1, 1]) m.box(mint, s * 2.42, 4.52, 7.32, 0.68, 0.33, 0.08)
}

function scope(m: Part) {
  const y = 11.9
  for (const z of [-19.13, -3.84]) {
    m.box(ink, 0, 8.07, z, 4.44, 2.48, 4.49, 0.56)
    m.box(steel, 0, 8.26, z, 5.26, 1.28, 2.6, 0.29)
    pin(m, -2.55, 8.26, z, 0.56)
  }
  m.drum(navy, 0, y, -11.71, 2.81, 26.49, 'z', 12)
  m.drum(iron, 0, y, -24.66, 4.83, 7.6, 'z', 12, 2.79)
  m.drum(rubber, 0, y, -31.13, 4.89, 5.84, 'z', 12)
  m.drum(orange, 0, y, -28.14, 4.97, 0.94, 'z', 12)
  for (const z of [-19.13, -3.84]) {
    m.drum(ink, 0, y, z, 3.48, 3.39, 'z', 12)
    m.drum(blue, 0, y, z, 3.57, 1.75, 'z', 12)
  }
  // Twin indexed turrets, top zero index and a painted witness line on the eyepiece.
  m.drum(rubber, 0, y + 3.52, -11.74, 2.44, 3.93, 'y', 12)
  m.drum(steel, 0, y + 4.09, -11.74, 2.51, 0.4, 'y', 12)
  m.drum(iron, 0, y + 5.49, -11.74, 2.09, 0.27, 'y', 12)
  m.box(orange, 0, y + 5.68, -10.66, 0.48, 0.14, 1.68)
  m.drum(ink, -3.6, y, -11.74, 2.51, 4.91, 'x', 12)
  m.drum(orange, -5.27, y, -11.74, 2.55, 0.59, 'x', 12)
  m.drum(iron, -6.12, y, -11.74, 1.97, 0.27, 'x', 12)
  m.drum(bone, 0, y, 1.58, 2.84, 4.33, 'z', 12, 4.1)
  m.drum(ink, 0, y, 5.06, 4.23, 4.55, 'z', 12)
  m.drum(blue, 0, y, 6.26, 4.33, 1.39, 'z', 12)
  m.drum(steel, 0, y, 7.38, 3.81, 0.29, 'z', 12)
  m.drum(ink, 0, y, 7.57, 3.46, 0.26, 'z', 12)
  m.drum(0x125468, 0, y, 7.73, 3.08, 0.15, 'z', 12)
  m.drum(0x143149, 0.24, y - 0.18, 7.84, 2.66, 0.08, 'z', 12)
  m.face(
    [
      [-2.59, y + 0.84, 7.91],
      [-1.71, y + 1.21, 7.91],
      [-0.5, y + 2.44, 7.91],
      [-1.6, y + 2.27, 7.91],
    ],
    mint,
  )
  m.face(
    [
      [0.77, y - 2.59, 7.91],
      [2.32, y - 1.24, 7.91],
      [2.53, y - 0.44, 7.91],
    ],
    teal,
  )
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    m.drum(
      i === 0 ? orange : edge,
      3.61 * Math.sin(a),
      y + 3.61 * Math.cos(a),
      7.57,
      i === 0 ? 0.25 : 0.1,
      0.15,
      'z',
      5,
    )
  }
}

function nightfall(m: Part, bolt: Part, mag: Part) {
  grip(m, false)
  m.box(navy, 0, 0.48, 9.16, 5.93, 6.94, 12.22, 1.42, 0, blue)
  m.box(rubber, 0, 4.01, 9.22, 6.28, 2.79, 12.53, 0.9)
  m.box(bone, 0, 1.25, -12.65, 6.71, 6.29, 36.47, 1.14, 0, edge)
  m.box(navy, 0, 2.08, -11.41, 6.83, 3.38, 32.53, 0.86, 0, blue)
  m.drum(iron, 0, 4.24, -12.06, 3.17, 34.27, 'z', 12)
  m.box(ink, 0, -0.6, -10.87, 5.86, 5.06, 10.64, 0.74)
  magazine(mag, -10.88, 4.66, 9.53, 10.49, 0)
  m.box(orange, 0, 1.91, -26.92, 6.92, 5.05, 2.48, 1.08)
  m.box(ink, -3.38, 2.42, -12.64, 0.18, 1.57, 17.21, 0.05)
  bolt.box(steel, -3.52, 2.39, -11.87, 0.24, 1.08, 12.53, 0.08)
  bolt.drum(steel, -4.84, 2.41, -5.92, 0.62, 3.68, 'x', 8)
  bolt.drum(ink, -7.07, 2.41, -5.92, 1.56, 2.46, 'x', 10)
  bolt.drum(orange, -7.84, 2.41, -5.92, 1.63, 0.45, 'x', 10)
  mark(m, -3.44, 1.17, 0.34, 1.41)
  pin(m, -3.4, 1.66, -23.94, 0.49)
  m.box(navy, 0, 2.98, -42.8, 5.44, 6.6, 27.51, 1.0, 0, iron)
  for (let i = 0; i < 6; i++) m.decal(ink, -2.74, -54.65 + i * 4, 1.94, 3.1, 2.01, -0.52)
  m.box(bone, 0, 0.26, -42.59, 5.77, 2.73, 28.71, 0.75, 0, edge)
  m.box(orange, 0, 2.33, -55.82, 5.93, 6.14, 1.4, 1.21)
  m.drum(iron, 0, 3, -61.73, 1.69, 16.64, 'z', 12)
  m.drum(rubber, 0, 3, -74.22, 2.55, 13.56, 'z', 12)
  for (let i = 0; i < 4; i++) m.drum(i === 3 ? orange : iron, 0, 3, -79.43 + i * 2.42, 2.69, 0.71, 'z', 12)
  rail(m, 7.25, -24.5, 1.4)
  scope(m)
}

/** Asymmetric clip point, raised spine, hollow grind and a separate sharpened edge. */
function knife(m: Part) {
  m.drum(ink, 0, 0, 0, 2.13, 13.3, 'z', 8)
  for (let i = 0; i < 7; i++) m.drum(i === 0 ? orange : blue, 0, 0, -5.46 + i * 1.8, 2.31, 1.04, 'z', 8)
  m.drum(steel, 0, 0, 6.86, 2.51, 1.44, 'z', 8)
  m.drum(orange, 0, 0, 7.56, 2.25, 0.55, 'z', 8)
  m.box(iron, 0, 0, -6.91, 3.45, 9.12, 1.37, 0.69, 0.09, steel)
  m.box(orange, 0, 0, -7.61, 2.45, 5.38, 0.77, 0.44)
  const tip: V = [0, 1.18, -31.73]
  for (const s of [-1, 1]) {
    const face = (paint: number, ...points: V[]) => m.face(s < 0 ? points.reverse() : points, paint)
    const a: V = [s * 0.38, 2.15, -7.87],
      b: V = [s * 0.38, 2.15, -22.8]
    const c: V = [s * 0.65, -0.38, -7.87],
      d: V = [s * 0.65, -0.38, -20.95]
    const e: V = [s * 0.08, -2.14, -9.32],
      f: V = [s * 0.08, -2.14, -20.51]
    face(blue, b, a, c, d)
    face(iron, tip, b, d)
    face(steel, d, c, e, f)
    face(edge, tip, d, f)
    face(bone, f, e, [0, -2.54, -9.42], [0, -2.54, -20.45])
    face(bone, tip, f, [0, -2.54, -20.45])
    face(steel, a, b, [0, 2.36, -22.77], [0, 2.36, -7.87])
    face(steel, b, tip, [0, 2.36, -22.77])
  }
  m.decal(ink, -0.67, -21.12, 0.42, 10.56, 0.96, -0.7)
  m.decal(orange, -0.69, -20.98, 0.61, 6.78, 0.59, -0.49)
  mark(m, -0.7, 0.53, -12.86, 0.69)
  for (let i = 0; i < 4; i++) m.box(ink, 0, 2.34, -10.32 - i * 1.67, 0.76, 0.37, 0.92, 0.08)
}

// Glove origins sit at the centre of each grip. The support hand wraps a horizontal
// handguard; the trigger hand wraps a vertical grip. Sleeves attach at the wrist.
export function triggerGlove(material: THREE.Material) {
  const m = new Part()
  m.box(rubber, 2.24, -4.7, 2.38, 4.4, 8.53, 7.1, 1.09, -0.22, navy)
  m.box(iron, 3.87, -4.71, 2.21, 1.72, 5.67, 5.31, 0.54, -0.2)
  m.box(navy, 2.35, -5.48, 5.67, 5.75, 6.96, 3.59, 1.02, 0.25, blue)
  // Curled front fingers with lighter reinforced intermediate phalanges.
  for (let i = 0; i < 3; i++) {
    const y = -2.94 - i * 1.93,
      z = -1.44 + i * 0.5
    m.box(rubber, 0.47, y, z, 6.59 - i * 0.34, 1.96, 3.13, 0.57, -0.16, iron)
    m.box(navy, -2.15 + i * 0.12, y, z + 1.17, 2.04, 1.87, 3.6, 0.54, -0.21, blue)
    m.box(ink, -3.01 + i * 0.12, y, z + 0.71, 0.63, 1.37, 1.72, 0.25, -0.21)
  }
  m.box(rubber, 2.15, -0.53, -1.26, 2.19, 2.08, 6.12, 0.62, 0.05, iron)
  m.box(navy, 0.86, -0.25, -3.28, 3.43, 1.65, 1.94, 0.41)
  m.box(navy, -0.56, -2.31, 4.32, 5.97, 2.92, 3.2, 0.82, 0.26, blue)
  m.box(rubber, -2.73, -1.89, 2.34, 2.35, 2.57, 4.7, 0.64, 0.29, iron)
  m.box(blue, -3.61, -1.62, 1.84, 0.79, 1.7, 2.57, 0.37, 0.23)
  m.box(orange, -4.05, -1.65, 1.54, 0.25, 1.07, 0.66, 0.1, 0.24)
  return m.mesh('trigger glove', material)
}

export function supportGlove(material: THREE.Material) {
  const m = new Part()
  m.box(rubber, -3.91, -0.05, 0.4, 4.64, 6.81, 8.73, 1.15, -0.14, navy)
  m.box(navy, -4.56, -1.07, 3.16, 5.63, 5.83, 6.91, 1.21, 0.39, blue)
  m.box(ink, -6.05, -0.66, 0.61, 1.22, 4.9, 6.84, 0.52, -0.14)
  m.box(blue, -6.67, -0.54, 0.86, 0.81, 3.73, 5.02, 0.36, -0.1)
  mark(m, -7.09, -1.04, -0.15, 1.28)
  // Four individual fingers, pads and staggered knuckle guards, then the hooked thumb.
  for (let i = 0; i < 4; i++) {
    const z = -3.19 + 2.04 * i,
      lift = i === 0 ? 0.45 : i === 3 ? 0.26 : 0
    m.box(ink, -0.81, -2.31 + lift, z, 8.27, 2.32, 1.99, 0.61, 0, iron)
    m.box(navy, 3.07, -1.13 + lift, z, 2.18, 3.96, 1.95, 0.63, 0, blue)
    m.box(iron, -4.18, -2.3 + lift, z, 2.7, 2.34, 1.64, 0.6, 0, rubber)
    m.box(i === 0 ? orange : blue, -5.42, -2.18 + lift, z, 0.54, 1.18, 1.09, 0.19)
  }
  m.box(rubber, -3.63, 2.87, -0.45, 2.77, 2.56, 7.59, 0.66, 0.19, iron)
  m.box(navy, -3.21, 3.58, -4.03, 2.64, 2.48, 3.64, 0.71, 0.11, blue)
  m.box(iron, -4.43, 3.64, -3.78, 0.74, 1.68, 2.71, 0.24, 0.13)
  m.box(orange, -4.81, 3.81, -2.97, 0.19, 1.14, 0.51, 0.07, 0.13)
  return m.mesh('support glove', material)
}

/** Along local +Z from glove to elbow. Forearms aim independently as the grip moves. */
export function sleeve(material: THREE.Material, left: boolean) {
  const m = new Part()
  m.drum(rubber, 0, 0, 2, 3.32, 6.81, 'z', 9, 4.17)
  m.drum(navy, 0, 0, 18.75, 4.4, 27.5, 'z', 9, 6.89)
  m.drum(blue, 0, 0, 10.84, 4.63, 6.17, 'z', 9, 5.82)
  m.drum(ink, 0, 0, 5.28, 4.83, 4.51, 'z', 10)
  m.drum(orange, 0, 0, 3.5, 4.95, 0.93, 'z', 10)
  m.drum(iron, 0, 0, 7.49, 5.06, 0.63, 'z', 10)
  m.drum(rubber, 0, 0, 14, 5.82, 1.3, 'z', 9)
  m.drum(blue, 0, 0, 23.63, 5.91, 12.68, 'z', 9, 7.64)
  m.box(iron, 0, 4.38, 5.1, 5.64, 2.07, 4.37, 0.66)
  m.box(ink, 0, 5.19, 5.07, 4.61, 0.99, 3.48, 0.39)
  if (left) {
    // Illuminated wrist compass, twin lume bars and an orange index tab.
    m.box(teal, 0, 5.7, 5.07, 3.77, 0.18, 2.72)
    m.box(mint, -0.48, 5.82, 5.02, 1.71, 0.09, 0.37)
    m.box(mint, 0.34, 5.82, 5.41, 0.36, 0.09, 1.15)
    m.box(orange, 1.36, 5.82, 5.08, 0.42, 0.1, 2.3)
  } else {
    m.box(bone, 0, 5.77, 5.02, 2.68, 0.29, 0.73)
  }
  return m.mesh(left ? 'left sleeve' : 'right sleeve', material)
}

export interface WeaponArt {
  body: THREE.Mesh
  action?: THREE.Mesh
  mag?: THREE.Mesh
  muzzle: THREE.Vector3
}

export function weaponArt(kind: Weapon, material: THREE.Material): WeaponArt {
  const body = new Part(),
    action = new Part(),
    mag = new Part()
  if (kind === 'knife') {
    knife(body)
    return { body: body.mesh(kind, material), muzzle: new THREE.Vector3(0, 1.18, -31.73) }
  }
  const build = { pistol: hummingbird, smg: viper, rifle: falcon, sniper: nightfall }
  const end = { pistol: -18.55, smg: -35.4, rifle: -59.88, sniper: -81 }
  build[kind](body, action, mag)
  return {
    body: body.mesh(kind, material),
    action: action.mesh('action', material),
    mag: mag.mesh('mag', material),
    muzzle: new THREE.Vector3(0, kind === 'pistol' ? 3.56 : 3, end[kind]),
  }
}
