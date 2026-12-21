import * as T from 'three'
import type { Arena } from '../config/arenas'
import type { Block } from '../config/port'
import { Batch, randomStream, tint, type Point } from './harborArt'

const ink = 0x233346,
  iron = 0x516677,
  cream = 0xffe7ba,
  orange = 0xf07321,
  cyan = 0x60e5dc,
  white = 0xfff4d9
const tau = Math.PI * 2
function sky(scene: T.Scene) {
  scene.background = new T.Color(0x93d8ea)
  scene.fog = new T.FogExp2(0xffd1a5, 0.0105)
  const sun = new T.DirectionalLight(0xffe8c2, 2.45)
  sun.position.set(-26, 48, -20)
  scene.add(sun, new T.HemisphereLight(0xf5fcff, 0xe7ab8c, 2.1))
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v; void main(){v=position;vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=q.xyww;}`,
      fragmentShader: `varying vec3 v;void main(){
      vec3 d=normalize(v);float h=max(d.y,0.);float l=length(d-normalize(vec3(-.65,.52,-1.)));
      vec3 c=mix(vec3(1.,.86,.67),vec3(.16,.63,.84),smoothstep(.015,.36,h));
      c=mix(c,vec3(.028,.23,.53),smoothstep(.3,1.,h));
      float streak=sin(d.x*18.+d.z*8.)*.01+sin(d.x*7.)*.028;
      c+=vec3(.19,.15,.09)*(1.-smoothstep(.0,.027,abs(h-.34-streak)))*smoothstep(-.2,.4,d.x);
      c+=vec3(1.,.7,.25)*(.04/(.03+l*l)+1.-smoothstep(.043,.047,l));gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  dome.renderOrder = 99
  dome.frustumCulled = false
  scene.add(dome)
}
// Terraced mesas. The silhouettes and colour strata are deterministic for every player.
function mesas(b: Batch) {
  const rand = randomStream(2384)
  for (let i = 0; i < 54; i++) {
    const angle = (tau * i) / 54,
      r = 46 + rand() * 32,
      x = Math.sin(angle) * r,
      z = Math.cos(angle) * r
    const h = 9 + rand() * 14 + (i % 7 === 0 ? 8 : 0),
      radius = 6 + rand() * 9,
      count = 8
    const base = Array.from({ length: count }, (_, j) => {
      const a = (j * tau) / count + angle,
        rr = radius * (0.85 + 0.16 * rand())
      return [rr * Math.cos(a), rr * Math.sin(a)]
    })
    const ring = (y: number, s: number) => base.map(([dx, dz]): Point => [x + dx * s, y, z + dz * s])
    let prev = ring(-2, 1.1)
    for (const [level, width, paint] of [
      [0.46, 1, 0xa24d35],
      [0.64, 0.83, 0xc26947],
      [0.7, 0.8, 0xe59565],
      [0.72, 0.74, 0xa4492c],
      [0.93, 0.7, 0xcd6d43],
      [1, 0.67, 0xe8a474],
    ]) {
      const next = ring(h * level, width)
      for (let j = 0; j < count; j++) {
        const k = (j + 1) % count
        b.quad(
          prev[k],
          prev[j],
          next[j],
          next[k],
          tint(paint, 0.67 + 0.35 * Math.sin((j * tau) / count + angle + 2.1)),
          0.72,
        )
      }
      prev = next
    }
    for (let j = 1; j < count - 1; j++) b.tri(prev[0], prev[j + 1], prev[j], 0xf8b47c)
  }
}
function pylon(b: Batch, x: number, z: number, h: number) {
  const at = (tier: number, sx: number, sz: number): Point => [
    x + sx * (2.7 - tier * 0.35),
    (tier * h) / 6,
    z + sz * (2.7 - tier * 0.35),
  ]
  for (let n = 0; n < 6; n++)
    for (const s of [-1, 1])
      for (const q of [-1, 1]) {
        b.beam(at(n, s, q), at(n + 1, s, q), 0.16, n > 3 ? orange : iron)
        b.beam(at(n, s, q), at(n + 1, -s, q), 0.075, iron)
        b.beam(at(n, s, q), at(n + 1, s, -q), 0.075, iron)
      }
  for (const y of [h * 0.71, h * 0.91]) {
    b.box(x, y, z, 11, 0.22, 0.55, ink)
    for (const s of [-1, 1]) {
      b.beam([x + s, y + 1.75, z], [x + 5.3 * s, y, z], 0.13, iron)
      b.box(x + 5 * s, y - 0.55, z, 0.16, 1.1, 0.16, ink)
      for (let i = 0; i < 5; i++) b.box(x + 5 * s, y - 0.22 - i * 0.18, z, 0.33, 0.08, 0.33, cyan)
    }
  }
}
function horizon(b: Batch) {
  for (const x of [-20, 16]) pylon(b, x, -30, 23)
  for (const h of [23 * 0.71, 23 * 0.91])
    for (const s of [-1, 1]) {
      let start: Point = [-20 + s * 5, h - 1.1, -30]
      for (let i = 1; i <= 18; i++) {
        const u = i / 18
        const next: Point = [-20 + s * 5 + 36 * u, h - 1.1 - 3.2 * Math.sin(u * Math.PI), -30]
        b.beam(start, next, 0.055, ink)
        start = next
      }
    }
  pylon(b, -29, 13, 17)
  pylon(b, 32, 2, 20)
  // Hyperboloid cooling towers, flared crowns and painted solar bands.
  for (const [x, z, h, r] of [
    [-6, -40, 23, 5.2],
    [5, -45, 29, 6.1],
    [36, 28, 21, 6],
    [-36, -9, 18, 5],
  ]) {
    let last: Point[] = []
    for (const [t, w, col] of [
      [0, 1.3, iron],
      [0.23, 1, 0x97897d],
      [0.53, 0.76, 0xddd4bb],
      [0.74, 0.76, cream],
      [0.82, 0.81, orange],
      [0.93, 0.9, cream],
      [0.98, 0.96, orange],
      [1, 0.99, iron],
    ]) {
      const row = Array.from(
        { length: 20 },
        (_, j): Point => [x + Math.sin((j * tau) / 20) * w * r, h * t, z + Math.cos((j * tau) / 20) * w * r],
      )
      if (last.length)
        for (let j = 0; j < 20; j++) {
          const next = (j + 1) % 20
          b.quad(
            last[j],
            last[next],
            row[next],
            row[j],
            tint(col, 0.65 + 0.34 * Math.cos((j * tau) / 20 + 1.65)),
            0.86,
          )
        }
      last = row
    }
  }
}
function floor(scene: T.Scene, map: Arena) {
  const canvas = document.createElement('canvas'),
    unit = 24
  canvas.width = map.width * unit
  canvas.height = map.depth * unit
  const c = canvas.getContext('2d')!,
    rand = randomStream(931)
  c.scale(unit, unit)
  c.translate(map.width / 2, map.depth / 2)
  const rect = (x: number, z: number, w: number, d: number, color: string) => {
    c.fillStyle = color
    c.fillRect(x - w / 2, z - d / 2, w, d)
  }
  rect(0, 0, map.width, map.depth, '#c78a5d')
  rect(5, 0, 24, 54, '#8e8580')
  rect(17, 0, 12, 29, '#697179')
  for (let i = -7; i < 7; i++)
    for (let j = -7; j < 7; j++) {
      const x = i * 4 + 2,
        z = j * 4 + 2
      if (x > -8) {
        rect(x, z, 3.96, 3.96, `rgba(240,210,175,${0.1 + 0.19 * rand()})`)
        rect(x, z - 2, 4, 0.045, '#594a4655')
      } else {
        rect(x, z, 4, 4, `rgba(232,171,116,${rand() * 0.3})`)
      }
    }
  for (let i = 0; i < 2800; i++)
    rect(50 * rand() - 25, 54 * rand() - 27, 0.02 + rand() * 0.35, 0.03 + rand() * 0.17, '#4829121d')
  for (const x of [-3, 3, 9, 13, 20]) {
    rect(x, 0, 0.12, 54, '#f4bd4a')
    for (let z = -26; z <= 26; z += 2) rect(x + 0.2, z, 0.05, 1.2, '#ffefc8')
  }
  for (let z = -26; z < 27; z += 7) {
    rect(6.1, z, 1.9, 0.42, '#374354')
    for (let i = 0; i < 16; i++) rect(5.23 + i * 0.116, z, 0.043, 0.42, '#8f938e')
  }
  for (const z of [18, 20, -21, -23])
    for (const s of [-1, 1]) {
      c.save()
      c.translate(s * 0.62, z)
      c.rotate((z < 0 ? -1 : 1) * s * 0.48)
      rect(0, 0, 1.46, 0.22, '#fff1cf')
      c.restore()
    }
  c.beginPath()
  c.arc(2, 0, 5.2, 0, tau)
  c.strokeStyle = '#ffc45b'
  c.lineWidth = 0.23
  c.stroke()
  rect(17, 0, 12.4, 21, '#12243b62')
  c.beginPath()
  for (const block of map.blocks) {
    const { x, z, w, d, h, y } = block,
      dx = (h + y) * 0.86,
      dz = (h + y) * 0.53,
      l = x - w / 2,
      r = x + w / 2,
      n = z - d / 2,
      s = z + d / 2
    c.moveTo(l, n)
    c.lineTo(r, n)
    c.lineTo(r + dx, n + dz)
    c.lineTo(r + dx, s + dz)
    c.lineTo(l + dx, s + dz)
    c.lineTo(l, s)
    c.closePath()
  }
  c.fillStyle = '#182b456b'
  c.fill()
  for (const { x, z, w, d, y } of map.blocks)
    if (y === 0) {
      rect(x, z, w + 0.55, d + 0.55, '#291c291e')
      rect(x, z, w + 0.19, d + 0.19, '#1b1c3029')
    }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const m = new T.Mesh(
    new T.PlaneGeometry(map.width, map.depth).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: texture }),
  )
  scene.add(m)
}
function structure(b: Batch, a: Block) {
  const { x, y, z, w, d, h, kind, color } = a,
    top = h + y
  if (kind === 'roof' && d < 1) return // pressure lines are drawn in pipework()
  if (kind === 'ramp') {
    const l = x - w / 2,
      r = x + w / 2,
      n = z - d / 2,
      s = z + d / 2
    b.quad([l, 0, s], [r, 0, s], [r, h, n], [l, h, n], iron)
    for (const side of [l, r]) b.tri([side, 0, n], [side, 0, s], [side, h, n], ink)
    b.box(x, h / 2, n, w, h, 0.035, ink)
    for (let i = 1; i < 28; i++) {
      const t = i / 28
      b.box(x, h * t + 0.004, s - d * t, w - 0.05, 0.026, 0.047, i % 7 ? 0x949b9d : orange)
    }
    for (const q of [-1, 1])
      b.beam([x + q * (w / 2 - 0.125), 0.03, s], [x + q * (w / 2 - 0.125), h + 0.03, n], 0.09, orange, 0.2)
    return
  }
  if (kind === 'container') {
    b.box(x, h * 0.32, z, w, h * 0.64, d, color)
    b.box(x, h * 0.73, z, w - 0.1, h * 0.18, d - 0.1, 0xd78754)
    b.box(x, h * 0.84, z, w - 0.15, 0.06, d - 0.15, 0x954b35)
    b.box(x, h * 0.92, z, w - 0.3, h * 0.16, d - 0.3, 0xc87548)
    for (let i = 0; i < 5; i++)
      b.box(x + (i - 2) * w * 0.15, h + 0.09, z, w * 0.14, 0.12 + (i % 2) * 0.15, d * 0.72, 0xe29a5f)
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        b.box(x + s * (w * 0.5 - 0.28), h * 0.4, z + t * (d * 0.5 - 0.26), 0.74, h * 0.79, 0.66, 0xad583b)
    return
  }
  b.box(x, y + h / 2, z, w, h, d, color)
  if (kind === 'wall') {
    b.box(x, top - 0.16, z, w + 0.04, 0.32, d + 0.04, iron)
    const side = w > d,
      span = Math.max(w, d)
    for (let i = -span / 2 + 1; i < span / 2; i += 4) {
      b.box(
        x + (side ? i : 0),
        h / 2,
        z + (side ? 0 : i),
        side ? 0.3 : w + 0.13,
        h + 0.15,
        side ? d + 0.13 : 0.3,
        iron,
      )
    }
    return
  }
  if (kind === 'roof' || kind === 'deck') {
    b.box(x, top - 0.13, z, w + 0.08, 0.17, d + 0.08, orange)
    for (let i = -d / 2 + 0.4; i < d / 2; i += 1.25) b.box(x, y + 0.01, z + i, w + 0.12, 0.12, 0.13, ink)
    if (kind === 'deck')
      for (const s of [-1, 1]) b.box(x + s * (w * 0.5 - 0.14), top + 0.01, z, 0.08, 0.02, d, cream)
    return
  }
  if (kind === 'column') {
    for (const level of [0.1, 0.15, 0.8, 0.9]) b.box(x, h * level, z, w + 0.085, 0.14, d + 0.085, ink)
    b.box(x, 0.23, z, w + 0.09, 0.46, d + 0.09, iron)
    return
  }
  const small = kind === 'crate'
  b.box(x, top - 0.08, z, w + 0.07, 0.15, d + 0.07, ink)
  b.box(x, y + 0.17, z, w + 0.035, 0.33, d + 0.035, iron)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1])
      b.box(x + s * (w / 2 - 0.07), y + h / 2, z + t * (d / 2 - 0.05), 0.19, h, 0.18, small ? 0x798b96 : iron)
    if (small) {
      for (let i = 0; i < 3; i++)
        b.box(x, y + h * 0.46 + i * 0.085, z + s * (d / 2 + 0.018), w * 0.48, 0.045, 0.045, ink)
      b.box(x, y + h * 0.77, z + s * (d / 2 + 0.025), w * 0.8, 0.11, 0.04, orange)
      b.box(x + s * (w / 2 + 0.013), y + h * 0.72, z, 0.04, 0.11, d * 0.8, cream)
    } else {
      if (h > 3) {
        b.box(x, y + h * 0.74, z + s * (d / 2 + 0.03), w, 0.32, 0.06, orange)
        b.box(x + s * (w / 2 + 0.03), y + h * 0.74, z, 0.055, 0.32, d, orange)
      }
      for (let i = -w / 2 + 0.48; i < w / 2 - 0.4; i += 0.98)
        b.box(x + i, y + h / 2, z + s * (d / 2 + 0.01), 0.059, h - 0.44, 0.05, 0x566573)
      for (let i = -d / 2 + 0.48; i < d / 2 - 0.4; i += 0.98)
        b.box(x + s * (w / 2 + 0.01), y + h / 2, z + i, 0.05, h - 0.44, 0.055, iron)
    }
  }
}
// One canvas atlas for all switchyard markings, including the large turbine intake.
function signs(scene: T.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!,
    b = new Batch()
  for (const [i, word] of ['02', 'GRID', 'HV', 'B-7'].entries()) {
    const left = 512 * (i % 2),
      top = 512 * Math.floor(i / 2)
    c.save()
    c.translate(left, top)
    c.fillStyle = '#142c3b'
    c.fillRect(0, 0, 512, 512)
    c.fillStyle = '#ff952f'
    c.fillRect(16, 16, 480, 14)
    c.fillStyle = '#edf5e9'
    c.textAlign = 'center'
    c.font = '900 262px Arial,sans-serif'
    c.fillText(word, 256, 322, 455)
    c.font = 'bold 42px Arial,sans-serif'
    c.fillStyle = '#86f5e5'
    c.fillText(i === 1 ? 'RED GORGE  /  02' : 'ENERGY   //   08', 256, 407)
    for (let j = 0; j < 12; j++) {
      c.fillStyle = '#f9a332'
      c.beginPath()
      const x = j * 40 + 12
      c.moveTo(x, 487)
      c.lineTo(x + 17, 448)
      c.lineTo(x + 36, 448)
      c.lineTo(x + 19, 487)
      c.fill()
    }
    c.restore()
  }
  function plaque(i: number, x: number, y: number, z: number, w: number, h: number, side = 1) {
    const u = (i % 2) / 2,
      v = 1 - Math.floor(i / 2) / 2
    b.quad(
      [x - (side * w) / 2, y - h / 2, z],
      [x + (side * w) / 2, y - h / 2, z],
      [x + (side * w) / 2, y + h / 2, z],
      [x - (side * w) / 2, y + h / 2, z],
      white,
      1,
      [u + 0.002, v - 0.498, u + 0.498, v - 0.002],
    )
  }
  plaque(0, 4.23, 2.43, 3.61, 1.93, 2.85)
  plaque(1, 2, 2.14, -3.61, 3, 2.86, -1)
  plaque(1, 0, 1.95, -15.88, 3.45, 2.6)
  plaque(2, 12.32, 2.75, 10.92, 2.56, 2.8)
  plaque(3, 17.8, 1.88, 20.35, 3.4, 2.6)
  plaque(2, 15.4, 1.74, -16.03, 2.4, 2.4)
  plaque(0, 16.6, 4.8, 10.92, 2.4, 1.95)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  b.addTo(scene, 'Grid / markings', { map: tex })
}
function pipework(b: Batch) {
  for (const z of [11, -12.5]) {
    for (const s of [-1, 1]) {
      const y = 6.55 + s * 0.45
      b.box(0, y, z, 21, 0.65, 0.69, s === 1 ? cream : orange)
      for (let x = -9; x < 10; x += 2.25) b.box(x, y, z, 0.12, 0.8, 0.8, ink)
    }
    for (const q of [-1, 1]) b.beam([q * 10, 4.36, z], [q * 8.1, 5.9, z], 0.19, iron)
    b.box(0, 7.56, z, 21, 0.2, 0.78, iron)
    for (let i = -10; i <= 10; i++) b.box(i, 7.98, z, 0.07, 0.85, 0.07, ink)
    b.box(0, 8.39, z, 20, 0.09, 0.09, ink)
  }
  // A radial, recessed turbine faces the player's approach.
  const pt = (t: number, r: number, z: number): Point => [0.88 + Math.cos(t) * r, 2.61 + Math.sin(t) * r, z]
  for (let i = 0; i < 36; i++) {
    const t = (i * tau) / 36,
      n = ((i + 1) * tau) / 36
    b.tri(pt(t, 1.96, 3.565), pt(n, 1.96, 3.565), pt(0, 0, 3.565), ink)
    b.quad(pt(t, 1.8, 3.58), pt(t, 2.02, 3.58), pt(n, 2.02, 3.58), pt(n, 1.8, 3.58), i % 3 === 0 ? orange : cream)
    if (i % 3 === 0)
      b.quad(
        pt(t, 0.34, 3.59),
        pt(t + 0.15, 0.44, 3.59),
        pt(t + 0.58, 1.72, 3.59),
        pt(t + 0.22, 1.69, 3.59),
        0x839eac,
      )
    b.tri(pt(t, 0.43, 3.62), pt(n, 0.43, 3.62), pt(0, 0, 3.62), cyan)
  }
  for (let i = 0; i < 3; i++) {
    const x = -0.38 + i * 1.6
    b.box(x, 5.65, 1.6, 1.22, 0.76, 2.7, iron)
    for (let j = 0; j < 7; j++) b.box(x, 5.67 + j * 0.042, 2.97, 0.95, 0.015, 0.025, ink)
  }
  for (const x of [1, 2.7]) {
    b.box(x, 7.55, -1, 0.54, 4.5, 0.54, iron)
    b.box(x, 9.1, -1, 0.58, 0.52, 0.58, orange)
    b.box(x, 9.8, -1, 0.68, 0.17, 0.68, ink)
  }
  // Interior cable trays and cool white fixture strips hang above the walkable volume.
  for (const x of [12.1, 15.35, 21]) {
    b.box(x, 5.72, 0, 0.38, 0.28, 20, ink)
    for (const z of [-7, -2, 3, 8]) b.box(x, 5.56, z, 0.27, 0.08, 3, cyan)
  }
}
export function buildCanyon(scene: T.Scene, map: Arena) {
  sky(scene)
  floor(scene, map)
  const back = new Batch(),
    site = new Batch()
  mesas(back)
  horizon(back)
  back.addTo(scene, 'Grid / canyon and towers', { side: T.DoubleSide })
  for (const a of map.blocks) structure(site, a)
  pipework(site)
  site.addTo(scene, 'Grid / switchgear and viaduct', { side: T.DoubleSide })
  signs(scene)
}
