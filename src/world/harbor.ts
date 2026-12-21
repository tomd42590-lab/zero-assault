import * as THREE from 'three'
import { PORT } from '../config/port'
import type { Block } from '../config/port'
import { apron, Batch, dusk, lit, randomStream, Stencils, tint, type Ink, type Point } from './harborArt'

const STEEL = 0x344658,
  INK = 0x1f3143,
  EDGE = 0x91a7af,
  PAINT = 0xe1e3d5
const AMBER = 0xf3a539,
  RED = 0xda4c32,
  ICE = 0xc5f9ff

/** Local facade coordinates: positive u is the viewer's right on every side,
 *  positive v measures up from the bottom, and depth goes out of the face. */
class Face {
  readonly length: number
  readonly nx: number
  readonly nz: number
  constructor(
    readonly b: Block,
    readonly side: number,
    readonly mesh: Batch,
    readonly decals: Stencils,
  ) {
    this.nx = side === 0 ? 1 : side === 1 ? -1 : 0
    this.nz = side === 4 ? 1 : side === 5 ? -1 : 0
    this.length = this.nx ? b.d : b.w
  }

  at(u: number, v: number, depth: number): Point {
    return [
      this.b.x + this.nx * (this.b.w / 2 + depth) + this.nz * u,
      this.b.y + v,
      this.b.z + this.nz * (this.b.d / 2 + depth) - this.nx * u,
    ]
  }

  panel(x: number, y: number, w: number, h: number, ink: Ink, depth = 0.009, foot = 1) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2
    this.mesh.quad(
      this.at(l, b, depth),
      this.at(r, b, depth),
      this.at(r, t, depth),
      this.at(l, t, depth),
      ink,
      foot,
    )
  }

  label(text: string, x: number, y: number, w: number, h: number, depth = 0.073, ink: Ink = 0xffffff) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2
    this.decals.mark(
      text,
      this.at(l, b, depth),
      this.at(r, b, depth),
      this.at(r, t, depth),
      this.at(l, t, depth),
      ink,
    )
  }

  // Folded metal returns catch a thin light edge on each corrugation.
  flutes(count: number, bottom: number, top: number, width: number, amount: number, ink: Ink) {
    const step = (this.length - 0.28) / count,
      half = (step * width) / 2
    const color = lit(ink, this.side)
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5 - count / 2) * step
      this.panel(u, (bottom + top) / 2, 2 * half, top - bottom, color, amount, 0.63)
      for (const s of [-1, 1]) {
        const a = u + s * half,
          b = a + s * amount
        const p = this.at(a, bottom, amount),
          q = this.at(b, bottom, 0.002)
        const r = this.at(a, top, amount),
          t = this.at(b, top, 0.002)
        if (s > 0) this.mesh.quad(p, q, t, r, tint(color, 0.54), 0.65)
        else this.mesh.quad(q, p, r, t, tint(color, 1.43), 0.65)
      }
    }
  }
}

function cargo(f: Face, index: number) {
  const { b, length: w, side } = f,
    h = b.h,
    base = lit(b.color, side)
  const rim = tint(base, 1.14),
    frame = tint(base, 0.56)
  const serial = '#' + (568201 + (index % 8) * 311)
  if (w > Math.min(b.w, b.d)) {
    f.flutes(Math.round(w * 2.5), 0.145, h - 0.16, 0.57, 0.042, b.color)
    f.panel(0, h - 0.17, w - 0.3, 0.064, frame, 0.05)
    f.label('freight', -0.22 * w, 1.67, Math.min(2.8, w * 0.36), 0.99, 0.058, PAINT)
    f.label(serial, w / 2 - 0.81, h - 0.63, 0.98, 0.45)
    f.label('danger', w / 2 - 0.76, 0.55, 0.36, 0.37)
    for (const s of [-1, 1]) f.label('hazard', s * (w / 2 - 0.61), 0.113, 0.74, 0.145)
  } else {
    // Recessed twin doors, lock rods, latches and hinges.
    f.panel(0, h / 2, w - 0.2, h - 0.14, frame)
    for (const s of [-1, 1]) {
      const x = s * (w / 4 - 0.02)
      f.panel(x, h / 2, w / 2 - 0.13, h - 0.34, base, 0.018, 0.69)
      for (const v of [0.56, 1.28, 2.07]) f.panel(x, v, w / 2 - 0.23, 0.035, frame, 0.023)
      for (const dx of [-0.34, 0.34]) {
        f.panel(x + dx, h / 2, 0.079, h - 0.42, STEEL, 0.029)
        f.panel(x + dx - 0.015, h / 2, 0.043, h - 0.42, EDGE, 0.035)
        f.panel(x + dx - 0.07, 0.93, 0.22, 0.075, PAINT, 0.045)
      }
      for (const v of [0.33, 1.13, 1.89, 2.47]) f.panel(s * (w / 2 - 0.163), v, 0.25, 0.085, STEEL, 0.052)
    }
    f.label(serial, 0.63, 2.18, 0.87, 0.39)
    f.label('danger', -0.65, 1.69, 0.43, 0.39)
    f.label('hazard', 0, 0.116, 1.34, 0.135)
  }
  for (const s of [-1, 1]) {
    f.panel(s * (w / 2 - 0.077), h / 2, 0.145, h - 0.01, rim, 0.059, 0.66)
    f.panel(s * (w / 2 - 0.142), h / 2, 0.031, h - 0.02, frame, 0.062)
  }
  for (const y of [0.08, h - 0.08]) {
    f.panel(0, y, w, 0.143, rim, 0.054)
    f.panel(0, y + 0.056, w, 0.026, tint(base, 1.6), 0.061)
    for (const s of [-1, 1]) f.panel(s * (w / 2 - 0.086), y, 0.114, 0.083, INK, 0.069)
  }
}

function crate(f: Face) {
  const { length: w, b, side } = f,
    h = b.h,
    wood = lit(b.color, side)
  const batten = tint(wood, 1.31),
    seam = tint(wood, 0.5)
  const count = Math.round(h / 0.31)
  for (let i = 1; i < count; i++) f.panel(0, (h * i) / count, w - 0.1, 0.025, seam)
  for (const s of [-1, 1]) {
    f.panel(s * (w / 2 - 0.084), h / 2, 0.16, h, batten, 0.023, 0.75)
    f.panel(s * (w / 2 - 0.24), h / 2, 0.08, h, STEEL, 0.024)
    for (const y of [0.08, h - 0.08]) {
      f.panel(s * (w / 2 - 0.16), y, 0.29, 0.15, STEEL, 0.045)
      f.panel(s * (w / 2 - 0.095), y, 0.043, 0.044, EDGE, 0.053)
    }
  }
  for (const y of [0.085, h - 0.085]) f.panel(0, y, w, 0.15, batten, 0.021)
  const k = w / 2 - 0.29
  f.mesh.quad(
    f.at(-k, 0.15, 0.032),
    f.at(-k + 0.19, 0.15, 0.032),
    f.at(k, h - 0.15, 0.032),
    f.at(k - 0.19, h - 0.15, 0.032),
    batten,
  )
  if (w >= 1.8) f.label('danger', -0.22 * w, 0.66 * h, 0.32, 0.27)
}

function perimeter(f: Face) {
  const { length: w, b, side } = f,
    h = b.h
  const base = lit(b.color, side)
  f.panel(0, 0.44, w, 0.88, STEEL, 0.012, 0.51)
  f.panel(0, 0.92, w, 0.084, AMBER, 0.016)
  f.panel(0, h - 0.125, w, 0.24, STEEL, 0.016)
  const count = Math.round(w / 3.75)
  for (let i = 1; i < count; i++) {
    const u = (i / count - 0.5) * w
    f.panel(u, h / 2, 0.12, h, tint(base, 0.55), 0.023)
    f.panel(u - 0.073, h / 2, 0.043, h, tint(base, 1.21), 0.027)
    for (const v of [1.22, 2.87]) f.panel(u + 0.21, v, 0.061, 0.06, STEEL, 0.026)
    if (i % 3 === 1) f.label('hazard', u + 1.2, 0.53, 1.96, 0.31)
  }
  for (const s of [-1, 0, 1]) {
    const u = s * w * 0.335
    const zone = f.nx ? (f.nx > 0 ? 'A' : 'C') : 'ABC'[s * f.nz + 1]
    f.panel(u, 2.13, 3.35, 2.35, tint(base, 0.82), 0.034)
    f.label(':' + zone + '0' + ('ABC'.indexOf(zone) + 1), u, 2.14, 2.94, 1.5, 0.049)
  }
}

function warehouse(f: Face) {
  const { b, length: w } = f,
    h = b.h,
    top = b.y > 0
  const interior = f.nx ? f.nx > 0 !== b.x > 15 : f.nz * b.z < 0
  const steel = interior ? 0x44617a : b.color
  f.flutes(Math.round(w * 2.25), top ? 0.2 : 1.6, h - 0.23, 0.71, 0.024, steel)
  if (!top) {
    f.panel(0, 0.78, w, 1.56, STEEL, 0.018, 0.52)
    f.panel(0, 1.55, w, 0.094, AMBER, 0.022)
  }
  f.panel(0, h - 0.16, w, 0.31, INK, 0.03)
  const bays = Math.max(1, Math.round(w / 4.5))
  for (let i = 0; i <= bays; i++) {
    const x = (i / bays - 0.5) * (w - 0.128)
    f.panel(x, h / 2, 0.126, h, STEEL, 0.031)
    f.panel(x - 0.04, h / 2, 0.034, h, EDGE, 0.037)
    if (!top && (i === 0 || i === bays)) {
      f.panel(x, 1.17, 0.15, 2.34, AMBER, 0.04)
      for (let j = 0; j < 4; j++) f.panel(x, 0.25 + j * 0.56, 0.155, 0.18, INK, 0.05)
    }
    if (i === bays || top) continue
    const centre = ((i + 0.5) / bays - 0.5) * w,
      span = w / bays - 0.6
    // High clerestory lights, not traversable windows.
    f.panel(centre, 5.27, span, 1.12, INK, 0.038)
    for (let j = 0; j < 5; j++) {
      const pane = centre + ((j - 2) * span) / 5
      f.panel(pane, 5.27, span / 5 - 0.08, 0.95, interior ? 0xf8b780 : 0x5896ae, 0.045, interior ? 0.46 : 0.28)
    }
    f.panel(centre, 5.38, span, 0.052, STEEL, 0.052)
    if (b.d > 8 && i % 2 === 0) f.label(':C', centre, 3.09, 1.7, 1.84)
  }
  if (top) {
    f.label('C-03', 0, h * 0.57, 2.73, 1.12)
    f.panel(0, 0.118, w, 0.234, INK, 0.042)
    f.label('hazard', 0, 0.118, Math.min(2.13, w), 0.22)
    f.panel(0, 0.434, 1.76, 0.18, STEEL, 0.045)
    f.panel(0, 0.417, 1.64, 0.092, ICE, 0.056)
  } else if (f.nz) {
    f.label(':03', 0, 3.14, Math.min(w * 0.74, 2.82), 1.78)
  }
}

function column(f: Face) {
  const { b, length: w } = f
  const h = b.h
  f.panel(0, 0.44, w, 0.86, STEEL, 0.013, 0.58)
  for (const s of [-1, 1]) {
    f.panel(s * w * 0.403, h / 2, 0.073, h, tint(lit(b.color, f.side), 0.56), 0.02)
    for (const y of [0.32, 0.72]) f.panel(s * w * 0.32, y, 0.068, 0.064, EDGE, 0.034)
  }
  f.label('hazard', 0, 1.08, w, 0.39)
  if (h < 4) return
  for (const y of [3.9, 7.8]) {
    f.panel(0, y, w, 0.26, STEEL, 0.029)
    f.panel(0, y + 0.106, w, 0.046, PAINT, 0.035)
  }
  f.label(':B', 0, 2.49, 0.53, 0.73)
  f.panel(0, 5.96, 0.26, 2.83, 0xd47929, 0.031)
  f.panel(0, 7.17, 0.19, 0.4, PAINT, 0.036)
}

function slope(batch: Batch, b: Block) {
  const { x, y, z, w, d, h } = b,
    e = x + w / 2,
    l = x - w / 2,
    s = z + d / 2,
    n = z - d / 2
  const nw: Point = [l, y + h, n],
    ne: Point = [e, y + h, n],
    sw: Point = [l, y, s],
    se: Point = [e, y, s]
  batch.quad(sw, se, ne, nw, 0x6f8995, 0.74)
  batch.quad([e, y, n], [l, y, n], nw, ne, STEEL)
  batch.tri(sw, nw, [l, y, n], STEEL)
  batch.tri(se, [e, y, n], ne, STEEL)
  const p = (u: number, t: number): Point => [u, y + h * t + 0.011, s - d * t]
  for (const u of [l + 0.13, e - 0.25]) batch.quad(p(u, 0), p(u + 0.12, 0), p(u + 0.12, 1), p(u, 1), AMBER)
  for (let i = 1; i <= 22; i++) {
    const t = i / 23,
      a = l + 0.34,
      c = e - 0.34
    batch.quad(p(a, t), p(c, t), p(c, t + 0.009), p(a, t + 0.009), STEEL)
    batch.quad(p(a, t + 0.009), p(c, t + 0.009), p(c, t + 0.013), p(a, t + 0.013), EDGE)
  }
}

function ceiling(batch: Batch, b: Block) {
  const { x, y, z, w, d } = b
  for (let i = -3; i <= 3; i++) {
    const depth = z + (i * d) / 7
    batch.box(x, y - 0.076, depth, w, 0.15, 0.2, STEEL)
    for (const dx of [-3.7, 3.7]) {
      batch.box(x + dx, y - 0.182, depth, 2.38, 0.085, 0.35, INK)
      batch.quad(
        [x + dx - 1, y - 0.23, depth - 0.12],
        [x + dx + 1, y - 0.23, depth - 0.12],
        [x + dx + 1, y - 0.23, depth + 0.12],
        [x + dx - 1, y - 0.23, depth + 0.12],
        ICE,
      )
    }
  }
  for (const s of [-1, 1]) batch.box(x + s * (w / 2 - 0.075), y + b.h, z, 0.15, 0.1, d, EDGE)
}

function blockGeometry(mesh: Batch, signs: Stencils, b: Block, i: number) {
  const { x, y, z, w, h, d, color, kind } = b
  if (kind === 'ramp') return slope(mesh, b)
  mesh.box(x, y + h / 2, z, w, h, d, color, kind === 'crate' ? 0.59 : 0.66)
  if (kind === 'roof') return ceiling(mesh, b)
  if (kind === 'crate') {
    for (const s of [-1, 1]) mesh.box(x + s * (w / 2 - 0.24), y + h, z, 0.08, 0.012, d, STEEL)
  }
  if (kind === 'container') {
    // Flush roof seams only. The walkable upper surface stays at y+h.
    const n = Math.round(Math.max(w, d) / 0.58)
    for (let j = 1; j < n; j++) {
      const u = j / n - 0.5
      mesh.quad(
        ...((w > d
          ? [
              [x + w * u, y + h + 0.006, z + d / 2 - 0.08],
              [x + w * u + 0.075, y + h + 0.006, z + d / 2 - 0.08],
              [x + w * u + 0.075, y + h + 0.006, z - d / 2 + 0.08],
              [x + w * u, y + h + 0.006, z - d / 2 + 0.08],
            ]
          : [
              [x - w / 2 + 0.08, y + h + 0.006, z + d * u],
              [x + w / 2 - 0.08, y + h + 0.006, z + d * u],
              [x + w / 2 - 0.08, y + h + 0.006, z + d * u - 0.075],
              [x - w / 2 + 0.08, y + h + 0.006, z + d * u - 0.075],
            ]) as [Point, Point, Point, Point]),
        tint(color, 0.92),
      )
    }
  }
  for (const side of [0, 1, 4, 5]) {
    const f = new Face(b, side, mesh, signs)
    if (kind === 'container') cargo(f, i)
    if (kind === 'crate') crate(f)
    if (kind === 'column') column(f)
    if (kind === 'wall' && f.length > 2 && f.nx * x + f.nz * z < 0) perimeter(f)
    if (kind === 'shed' && f.length > 0.7) warehouse(f)
    if (kind === 'deck') {
      f.panel(0, h / 2, f.length, h - 0.075, STEEL)
      for (let j = 0; j < Math.floor(f.length / 2.25); j++)
        f.label('hazard', 1.2 + j * 2.25 - f.length / 2, h / 2, 1.8, 0.21)
    }
  }
}

/** Upper structure only. All four load-bearing legs are map blocks. */
function gantry(m: Batch, decals: Stencils) {
  const { x, z, height: y, width: w, depth: d } = PORT.crane
  const orange = 0xe88829,
    rail = 0x46556a,
    light = 0xffdb95
  for (const s of [-1, 1]) {
    const row = z + (s * d) / 2,
      span = w + 3.6
    m.box(x, y + 0.51, row, span, 1.06, 0.81, AMBER)
    m.box(x, y + 1.11, row, span + 0.1, 0.16, 1.03, orange)
    m.box(x, y - 0.053, row, span + 0.1, 0.15, 1.02, rail)
    m.box(x, y + 0.45, row + s * 0.42, span, 0.16, 0.044, orange)
    const board = new Face(
      { kind: 'column', x, y, z: row, w: span, h: 1.06, d: 0.9, color: AMBER },
      s > 0 ? 4 : 5,
      m,
      decals,
    )
    board.label('B-02', 0, 0.55, 3, 0.91)
    for (const k of [-1, 1]) {
      board.label('hazard', k * (span / 2 - 0.87), 0.52, 1.59, 0.82)
      const bx = x + (k * w) / 2
      m.beam([bx, y - 1.81, row], [bx - k * 1.86, y, row], 0.36, orange, 0.35)
      m.box(bx, y - 0.2, row, 1.16, 0.47, 1.23, rail)
      m.box(x + k * 4.1, y - 0.22, row, 0.99, 0.18, 0.42, INK)
      m.box(x + k * 4.1, y - 0.28, row, 0.82, 0.14, 0.43, light)
    }
    // Access catwalk and bolted ribs.
    for (let i = -6; i <= 6; i++) {
      const dx = x + i * 1.27
      m.box(dx, y + 1.69, row, 0.065, 1.04, 0.064, rail)
      if (Math.abs(i) > 1 && Math.abs(i) < 6) m.box(dx, y + 0.52, row, 0.094, 1, 0.91, orange)
    }
    for (const dh of [1.69, 2.17]) m.box(x, y + dh, row, 15.26, 0.061, 0.056, rail)
    const edge = x + (s * w) / 2
    m.box(edge, y + 0.45, z, 0.93, 0.97, d, orange)
    m.box(edge, y + 0.95, z, 1.08, 0.13, d, AMBER)
    for (const k of [-1, 1]) {
      m.beam([edge, y - 2.25, z + (k * d) / 2], [edge, y, z + k * 0.77], 0.25, AMBER, 0.28)
      m.box(edge, y + 2.33, z + (k * d) / 2, 0.16, 0.22, 0.16, RED)
    }
  }
  // Driver cabin above the east support, crossed cable stays and hoist block.
  const cab = x + w / 2,
    trolley = x + 1.94
  m.box(cab, y + 1.39, z, 2.22, 0.33, 2.32, rail)
  m.box(cab, y + 2.5, z, 1.84, 2.03, 2.17, AMBER)
  m.box(cab, y + 2.77, z, 1.9, 1.16, 2.23, 0x21546c)
  m.box(cab, y + 3.62, z, 2.15, 0.21, 2.42, rail)
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) m.box(cab + s * 0.91, y + 2.7, z + k * 1.06, 0.105, 1.45, 0.12, AMBER)
    m.box(cab, y + 2.76, z + s * 1.13, 0.079, 1.17, 0.08, rail)
    m.box(trolley + s * 0.81, y + 0.87, z, 0.25, 0.31, d, STEEL)
    m.beam([trolley + s * 0.77, y, z], [trolley + s * 0.39, y - 2.48, z], 0.047, INK)
    m.beam([trolley + s * 0.49, y, z + 0.47], [trolley + s * 0.31, y - 2.43, z], 0.043, INK)
  }
  m.box(trolley, y + 1.06, z, 2, 0.62, 1.9, orange)
  m.box(trolley, y - 2.51, z, 1.31, 0.6, 0.65, rail)
  const weight: Block = { kind: 'column', x: trolley, y: y - 2.81, z, w: 1.31, h: 0.6, d: 0.65, color: rail }
  for (const side of [4, 5]) new Face(weight, side, m, decals).label('hazard', 0, 0.3, 1.19, 0.43)
  const hook: Point[] = [
    [trolley, y - 2.8, z],
    [trolley, y - 3.02, z],
    [trolley - 0.2, y - 3.21, z],
    [trolley - 0.06, y - 3.45, z],
    [trolley + 0.19, y - 3.42, z],
    [trolley + 0.25, y - 3.22, z],
  ]
  for (let j = 1; j < hook.length; j++) m.beam(hook[j - 1], hook[j], 0.143, STEEL)
}

/** Dockside silhouettes outside the playable footprint. */
function shipLoader(m: Batch, x: number, z: number, size: number, dir: number, paint: number) {
  const p = (u: number, v: number, t = 0): Point => [x + dir * u * size, v * size, z + t * size]
  const strut = (a: Point, b: Point, width: number, color: number = paint) => m.beam(a, b, width * size, color)
  const slab = (u: number, v: number, w: number, h: number, d: number, color: number = paint) =>
    m.box(...p(u, v), w * size, h * size, d * size, color)
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) strut(p(s * 5, 0, k * 2.5), p(s * 2.46, 15, k * 2.5), 0.83)
    strut(p(s * 4.1, 14.6), p(-0.73, 24.7), 0.54)
    strut(p(-0.73, 24.7), p(s > 0 ? 9 : -8, 15.25), 0.14, INK)
    strut(p(-0.73, 24.7), p(18, 17.5), 0.105, INK)
    strut(p(10 + s * 0.64, 16), p(10 + s * 0.35, 8.5), 0.1, INK)
    strut(p(s * 3.2, 9, -2.5), p(s * 3.2, 9, 2.5), 0.41)
  }
  slab(0, 14.75, 18.7, 1.34, 5.6)
  slab(-6.4, 16.6, 4.7, 2.7, 4.1, STEEL)
  slab(2.8, 13.61, 2.7, 1.69, 3.4, INK)
  slab(10, 8.21, 3.7, 0.65, 1.25, STEEL)
  strut(p(5, 14.5), p(21, 18), 0.49)
  strut(p(5, 15.85), p(21, 19.24), 0.31)
  for (let i = 0; i < 9; i++) {
    const u = 5 + i * 1.77,
      v = 14.55 + i * 0.376
    strut(p(u, v), p(u + 1.77, v + 1.55), 0.19)
  }
  slab(-0.73, 24.83, 0.41, 0.49, 0.42, 0xff4d28)
}

function skyline(m: Batch) {
  const random = randomStream(703)
  // Freighter, bridge, radar mast, deck cargo. Its bow frames the north lane.
  const hull = 0x273849
  m.box(7, 1.23, -53, 57, 6.1, 10, hull)
  m.box(7, 4.41, -53, 57.2, 0.49, 10.3, 0xa14434)
  m.box(21, 8.09, -53, 8.9, 7.12, 7.4, 0xacb7b8)
  m.box(21, 11.29, -53, 11.5, 2.05, 8.4, 0x455869)
  m.box(21, 12.39, -53, 12.06, 0.27, 8.6, PAINT)
  for (let i = -5; i <= 5; i++) m.box(21 + i, 11.54, -48.78, 0.78, 0.62, 0.1, i % 4 ? 0x20485c : AMBER)
  m.box(21, 15.32, -53, 0.27, 6, 0.35, STEEL)
  m.box(21, 16, -53, 3.2, 0.2, 0.36, STEEL)
  m.box(21, 18.37, -53, 0.31, 0.31, 0.31, RED)
  for (let i = 0; i < 6; i++) {
    for (let k = 0; k < (i % 3 === 0 ? 2 : 1); k++) {
      m.box(-17.8 + i * 5.7, 5.78 + k * 2.39, -52, 5.62, 2.29, 2.47, [0x356b7c, 0x9b4838, 0x45546b][(i + k) % 3])
    }
  }
  shipLoader(m, -40, -49, 1.07, 1, 0xa94735)
  shipLoader(m, 40, -60, 1.43, -1, 0xbb5f3c)
  shipLoader(m, 6, -82, 0.88, -1, STEEL)
  shipLoader(m, -56, 7, 1.25, 1, 0x45596d)
  shipLoader(m, 41, 45, 1.25, -1, 0x9e4734)
  shipLoader(m, -28, 72, 1.05, 1, STEEL)
  for (let i = 0; i < 77; i++) {
    const angle = (i * Math.PI * 2) / 77,
      range = random() * 39 + 70
    const x = Math.sin(angle) * range,
      z = Math.cos(angle) * range
    const h = 5 + random() ** 2 * 14,
      top = 0x586476
    m.box(x, h / 2, z, 4 + random() * 13, h, 8, top)
    if (i % 4 === 0) m.box(x, h + 1.5, z, 4, 3, 4, STEEL)
    if (i % 9 === 0) {
      m.box(x - 2.4, 12, z, 1.35, 24, 1.35, STEEL)
      for (let j = 0; j < 3; j++) m.box(x - 2.4, 23.4 - j * 2.1, z, 1.39, 0.67, 1.39, RED)
    }
  }
  // Quay lamps, outboard of the concrete perimeter (no level collision).
  for (const s of [-1, 1]) {
    for (const z of [-23, 0, 23]) {
      const x = s * 24.8
      m.box(x, 4.65, z, 0.16, 9.3, 0.16, STEEL)
      m.beam([x, 8.6, z], [x - s * 1.43, 9.54, z], 0.15, STEEL)
      m.box(x - s * 1.61, 9.52, z, 0.82, 0.28, 1.39, INK)
      m.box(x - s * 1.76, 9.41, z, 0.68, 0.18, 1.24, 0xffdb8a)
    }
  }
}

/** Thin, broken cloud shelves taper to a warm cut edge. */
function wisps(m: Batch) {
  const rng = randomStream(977)
  for (let i = 0; i < 48; i++) {
    const angle = Math.PI * 2 * rng(),
      y = 15 + rng() * 68,
      radius = 152 + rng() * 46
    const span = 6 + rng() * 46,
      height = 0.69 + rng() * 2.34
    const p = (s: number, t: number): Point => [
      Math.sin(angle) * radius + Math.cos(angle) * s,
      y + t,
      -Math.cos(angle) * radius + Math.sin(angle) * s,
    ]
    const color = y > 49 ? 0xcf7f89 : 0xffab82
    m.quad(p(-span / 2, 0), p(span / 2, 0.32), p(0.22 * span, height * 0.8), p(-0.3 * span, height), color, 1.29)
    m.quad(
      p(-0.22 * span, height * 0.61),
      p(0.22 * span, height * 0.8),
      p(0.17 * span, 1.56 * height),
      p(-0.07 * span, 2.19 * height),
      color,
    )
  }
  // A small flock over the ship, beyond the sight lines.
  for (let i = 0; i < 9; i++) {
    const x = 5 + i * 1.89,
      y = 21 + Math.abs(4 - i) + rng() * 1.74,
      z = -75 + rng() * 4
    for (const s of [-1, 1]) m.tri([x, y, z], [x + s * 0.81, y + 0.37, z], [x + s * 0.27, y + 0.25, z], 0x5f5266)
  }
}

/** Build once per level. No external assets, render hooks or per-frame updates. */
export function buildHarbor(scene: THREE.Scene, blocks: readonly Block[]): void {
  dusk(scene)
  apron(scene, blocks)
  const structures = new Batch(),
    horizon = new Batch(),
    clouds = new Batch(),
    signs = new Stencils()
  blocks.forEach((b, i) => blockGeometry(structures, signs, b, i))
  gantry(structures, signs)
  skyline(horizon)
  wisps(clouds)
  structures.addTo(scene, 'Harbor / hard cover & gantry')
  horizon.addTo(scene, 'Harbor / offshore terminal')
  signs.addTo(scene)
  clouds.addTo(scene, 'Harbor / cirrus', { side: THREE.DoubleSide, fog: false })
}
