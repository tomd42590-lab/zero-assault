import * as THREE from 'three'
import { PORT } from '../config/port'
import type { Block } from '../config/port'
import { apron, Batch, dusk, lit, randomStream, Stencils, tint, type Ink, type Point } from './harborArt'

const STEEL = 0x344658, INK = 0x1f3143, EDGE = 0x91a7af, PAINT = 0xe1e3d5
const AMBER = 0xf3a539, RED = 0xda4c32, ICE = 0xc5f9ff

/** Local facade coordinates: positive u is the viewer's right on every side,
 *  positive v measures up from the bottom, and depth goes out of the face. */
class Face {
  readonly length: number
  readonly nx: number
  readonly nz: number
  constructor(readonly b: Block, readonly side: number, readonly mesh: Batch, readonly decals: Stencils) {
    this.nx = side === 0 ? 1 : side === 1 ? -1 : 0
    this.nz = side === 4 ? 1 : side === 5 ? -1 : 0
    this.length = this.nx ? b.d : b.w
  }

  at(u: number, v: number, depth: number): Point {
    return [this.b.x + this.nx * (this.b.w / 2 + depth) + this.nz * u,
      this.b.y + v, this.b.z + this.nz * (this.b.d / 2 + depth) - this.nx * u]
  }

  panel(x: number, y: number, w: number, h: number, ink: Ink, depth = .009, foot = 1) {
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2
    this.mesh.quad(this.at(l,b,depth), this.at(r,b,depth), this.at(r,t,depth), this.at(l,t,depth), ink, foot)
  }

  label(text: string, x: number, y: number, w: number, h: number, depth = .073, ink: Ink = 0xffffff) {
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2
    this.decals.mark(text, this.at(l,b,depth), this.at(r,b,depth), this.at(r,t,depth), this.at(l,t,depth), ink)
  }

  // Folded metal returns catch a thin light edge on each corrugation.
  flutes(count: number, bottom: number, top: number, width: number, amount: number, ink: Ink) {
    const step = (this.length - .28) / count, half = step * width / 2
    const color = lit(ink, this.side)
    for (let i = 0; i < count; i++) {
      const u = (i + .5 - count / 2) * step
      this.panel(u, (bottom + top) / 2, 2 * half, top - bottom, color, amount, .63)
      for (const s of [-1,1]) {
        const a = u + s * half, b = a + s * amount
        const p = this.at(a, bottom, amount), q = this.at(b, bottom, .002)
        const r = this.at(a, top, amount), t = this.at(b, top, .002)
        if (s > 0) this.mesh.quad(p,q,t,r, tint(color, .54), .65)
        else this.mesh.quad(q,p,r,t, tint(color, 1.43), .65)
      }
    }
  }
}

function cargo(f: Face, index: number) {
  const { b, length: w, side } = f, h = b.h, base = lit(b.color, side)
  const rim = tint(base, 1.14), frame = tint(base, .56)
  const serial = '#' + (568201 + (index % 8) * 311)
  if (w > Math.min(b.w, b.d)) {
    f.flutes(Math.round(w * 2.5), .145, h - .16, .57, .042, b.color)
    f.panel(0, h - .17, w - .3, .064, frame, .05)
    f.label('freight', -.22 * w, 1.67, Math.min(2.8, w * .36), .99, .058, PAINT)
    f.label(serial, w / 2 - .81, h - .63, .98, .45)
    f.label('danger', w / 2 - .76, .55, .36, .37)
    for (const s of [-1,1]) f.label('hazard', s * (w / 2 - .61), .113, .74, .145)
  } else {
    // Recessed twin doors, lock rods, latches and hinges.
    f.panel(0, h / 2, w - .2, h - .14, frame)
    for (const s of [-1,1]) {
      const x = s * (w / 4 - .02)
      f.panel(x,h / 2,w / 2 - .13,h - .34, base,.018,.69)
      for (const v of [.56,1.28,2.07]) f.panel(x, v, w / 2 - .23, .035, frame,.023)
      for (const dx of [-.34,.34]) {
        f.panel(x + dx, h / 2, .079, h - .42, STEEL,.029)
        f.panel(x + dx - .015, h / 2, .043, h - .42, EDGE,.035)
        f.panel(x + dx - .07, .93, .22, .075, PAINT,.045)
      }
      for (const v of [.33,1.13,1.89,2.47]) f.panel(s * (w / 2 - .163), v, .25, .085, STEEL,.052)
    }
    f.label(serial, .63, 2.18, .87, .39)
    f.label('danger', -.65, 1.69, .43, .39)
    f.label('hazard', 0, .116, 1.34, .135)
  }
  for (const s of [-1,1]) {
    f.panel(s * (w / 2 - .077), h / 2, .145, h - .01, rim, .059,.66)
    f.panel(s * (w / 2 - .142), h / 2, .031, h - .02, frame,.062)
  }
  for (const y of [.08,h - .08]) {
    f.panel(0,y,w,.143,rim,.054)
    f.panel(0,y + .056,w,.026,tint(base,1.6),.061)
    for (const s of [-1,1]) f.panel(s * (w / 2 - .086),y,.114,.083,INK,.069)
  }
}

function crate(f: Face) {
  const { length: w, b, side } = f, h = b.h, wood = lit(b.color, side)
  const batten = tint(wood,1.31), seam = tint(wood,.5)
  const count = Math.round(h / .31)
  for (let i = 1; i < count; i++) f.panel(0, h * i / count, w - .1,.025,seam)
  for (const s of [-1,1]) {
    f.panel(s * (w / 2 - .084), h / 2, .16, h, batten,.023,.75)
    f.panel(s * (w / 2 - .24), h / 2, .08, h, STEEL,.024)
    for (const y of [.08,h - .08]) {
      f.panel(s * (w / 2 - .16), y,.29,.15, STEEL,.045)
      f.panel(s * (w / 2 - .095), y,.043,.044, EDGE,.053)
    }
  }
  for (const y of [.085,h - .085]) f.panel(0,y,w,.15,batten,.021)
  const k = w / 2 - .29
  f.mesh.quad(f.at(-k,.15,.032),f.at(-k + .19,.15,.032),f.at(k,h - .15,.032),f.at(k - .19,h - .15,.032),batten)
  if (w >= 1.8) f.label('danger',-.22 * w,.66 * h,.32,.27)
}

function perimeter(f: Face) {
  const { length: w, b, side } = f, h = b.h
  const base = lit(b.color,side)
  f.panel(0,.44,w,.88,STEEL,.012,.51)
  f.panel(0,.92,w,.084,AMBER,.016)
  f.panel(0,h - .125,w,.24,STEEL,.016)
  const count = Math.round(w / 3.75)
  for (let i = 1; i < count; i++) {
    const u = (i / count - .5) * w
    f.panel(u,h / 2,.12,h,tint(base,.55),.023)
    f.panel(u - .073,h / 2,.043,h,tint(base,1.21),.027)
    for (const v of [1.22,2.87]) f.panel(u + .21,v,.061,.06,STEEL,.026)
    if (i % 3 === 1) f.label('hazard',u + 1.2,.53,1.96,.31)
  }
  for (const s of [-1,0,1]) {
    const u = s * w * .335
    const zone = f.nx ? (f.nx > 0 ? 'A' : 'C') : 'ABC'[s * f.nz + 1]
    f.panel(u,2.13,3.35,2.35,tint(base,.82),.034)
    f.label(':' + zone + '0' + ('ABC'.indexOf(zone) + 1),u,2.14,2.94,1.5,.049)
  }
}

function warehouse(f: Face) {
  const { b, length: w } = f, h = b.h, top = b.y > 0
  const interior = f.nx ? f.nx > 0 !== (b.x > 15) : f.nz * b.z < 0
  const steel = interior ? 0x44617a : b.color
  f.flutes(Math.round(w * 2.25), top ? .2 : 1.6, h - .23, .71,.024,steel)
  if (!top) {
    f.panel(0,.78,w,1.56,STEEL,.018,.52)
    f.panel(0,1.55,w,.094,AMBER,.022)
  }
  f.panel(0,h - .16,w,.31,INK,.03)
  const bays = Math.max(1, Math.round(w / 4.5))
  for (let i = 0; i <= bays; i++) {
    const x = (i / bays - .5) * (w - .128)
    f.panel(x,h / 2,.126,h,STEEL,.031)
    f.panel(x - .04,h / 2,.034,h,EDGE,.037)
    if (!top && (i === 0 || i === bays)) {
      f.panel(x,1.17,.15,2.34,AMBER,.04)
      for (let j = 0; j < 4; j++) f.panel(x,.25 + j * .56,.155,.18,INK,.05)
    }
    if (i === bays || top) continue
    const centre = ((i + .5) / bays - .5) * w, span = w / bays - .6
    // High clerestory lights, not traversable windows.
    f.panel(centre,5.27,span,1.12,INK,.038)
    for (let j = 0; j < 5; j++) {
      const pane = centre + (j - 2) * span / 5
      f.panel(pane,5.27,span / 5 - .08,.95, interior ? 0xf8b780 : 0x5896ae,.045, interior ? .46 : .28)
    }
    f.panel(centre,5.38,span,.052,STEEL,.052)
    if (b.d > 8 && i % 2 === 0) f.label(':C',centre,3.09,1.7,1.84)
  }
  if (top) {
    f.label('C-03',0,h * .57,2.73,1.12)
    f.panel(0,.118,w,.234,INK,.042)
    f.label('hazard',0,.118,Math.min(2.13,w),.22)
    f.panel(0,.434,1.76,.18,STEEL,.045)
    f.panel(0,.417,1.64,.092,ICE,.056)
  } else if (f.nz) {
    f.label(':03',0,3.14,Math.min(w * .74,2.82),1.78)
  }
}

function column(f: Face) {
  const { b, length: w } = f
  const h = b.h
  f.panel(0,.44,w,.86,STEEL,.013,.58)
  for (const s of [-1,1]) {
    f.panel(s * w * .403,h / 2,.073,h,tint(lit(b.color,f.side),.56),.02)
    for (const y of [.32,.72]) f.panel(s * w * .32,y,.068,.064,EDGE,.034)
  }
  f.label('hazard',0,1.08,w,.39)
  if (h < 4) return
  for (const y of [3.9,7.8]) {
    f.panel(0,y,w,.26,STEEL,.029)
    f.panel(0,y + .106,w,.046,PAINT,.035)
  }
  f.label(':B',0,2.49,.53,.73)
  f.panel(0,5.96,.26,2.83,0xd47929,.031)
  f.panel(0,7.17,.19,.4,PAINT,.036)
}

function slope(batch: Batch, b: Block) {
  const { x, y, z, w, d, h } = b, e = x + w / 2, l = x - w / 2, s = z + d / 2, n = z - d / 2
  const nw: Point = [l,y + h,n], ne: Point = [e,y + h,n], sw: Point = [l,y,s], se: Point = [e,y,s]
  batch.quad(sw,se,ne,nw,0x6f8995,.74)
  batch.quad([e,y,n],[l,y,n],nw,ne,STEEL)
  batch.tri(sw,nw,[l,y,n],STEEL); batch.tri(se,[e,y,n],ne,STEEL)
  const p = (u: number, t: number): Point => [u, y + h * t + .011, s - d * t]
  for (const u of [l + .13,e - .25]) batch.quad(p(u,0),p(u + .12,0),p(u + .12,1),p(u,1),AMBER)
  for (let i = 1; i <= 22; i++) {
    const t = i / 23, a = l + .34, c = e - .34
    batch.quad(p(a,t),p(c,t),p(c,t + .009),p(a,t + .009),STEEL)
    batch.quad(p(a,t + .009),p(c,t + .009),p(c,t + .013),p(a,t + .013),EDGE)
  }
}

function ceiling(batch: Batch, b: Block) {
  const { x, y, z, w, d } = b
  for (let i = -3; i <= 3; i++) {
    const depth = z + i * d / 7
    batch.box(x,y - .076,depth,w,.15,.2,STEEL)
    for (const dx of [-3.7,3.7]) {
      batch.box(x + dx,y - .182,depth,2.38,.085,.35,INK)
      batch.quad([x + dx - 1,y - .23,depth - .12],[x + dx + 1,y - .23,depth - .12],
        [x + dx + 1,y - .23,depth + .12],[x + dx - 1,y - .23,depth + .12],ICE)
    }
  }
  for (const s of [-1,1]) batch.box(x + s * (w / 2 - .075),y + b.h,z,.15,.1,d,EDGE)
}

function blockGeometry(mesh: Batch, signs: Stencils, b: Block, i: number) {
  const { x, y, z, w, h, d, color, kind } = b
  if (kind === 'ramp') return slope(mesh,b)
  mesh.box(x,y + h / 2,z,w,h,d,color,kind === 'crate' ? .59 : .66)
  if (kind === 'roof') return ceiling(mesh,b)
  if (kind === 'crate') {
    for (const s of [-1,1]) mesh.box(x + s * (w / 2 - .24),y + h,z,.08,.012,d,STEEL)
  }
  if (kind === 'container') {
    // Flush roof seams only. The walkable upper surface stays at y+h.
    const n = Math.round(Math.max(w,d) / .58)
    for (let j = 1; j < n; j++) {
      const u = j / n - .5
      mesh.quad(...(w > d ? [
        [x + w*u,y+h+.006,z+d/2-.08],[x+w*u+.075,y+h+.006,z+d/2-.08],
        [x + w*u+.075,y+h+.006,z-d/2+.08],[x+w*u,y+h+.006,z-d/2+.08],
      ] : [
        [x-w/2+.08,y+h+.006,z+d*u],[x+w/2-.08,y+h+.006,z+d*u],
        [x+w/2-.08,y+h+.006,z+d*u-.075],[x-w/2+.08,y+h+.006,z+d*u-.075],
      ]) as [Point,Point,Point,Point], tint(color,.92))
    }
  }
  for (const side of [0,1,4,5]) {
    const f = new Face(b,side,mesh,signs)
    if (kind === 'container') cargo(f,i)
    if (kind === 'crate') crate(f)
    if (kind === 'column') column(f)
    if (kind === 'wall' && f.length > 2 && f.nx * x + f.nz * z < 0) perimeter(f)
    if (kind === 'shed' && f.length > .7) warehouse(f)
    if (kind === 'deck') {
      f.panel(0,h / 2,f.length,h - .075,STEEL)
      for (let j = 0; j < Math.floor(f.length / 2.25); j++) f.label('hazard',1.2 + j * 2.25 - f.length / 2,h / 2,1.8,.21)
    }
  }
}

/** Upper structure only. All four load-bearing legs are map blocks. */
function gantry(m: Batch, decals: Stencils) {
  const { x, z, height: y, width: w, depth: d } = PORT.crane
  const orange = 0xe88829, rail = 0x46556a, light = 0xffdb95
  for (const s of [-1,1]) {
    const row = z + s * d / 2, span = w + 3.6
    m.box(x,y + .51,row,span,1.06,.81,AMBER)
    m.box(x,y + 1.11,row,span + .1,.16,1.03,orange)
    m.box(x,y - .053,row,span + .1,.15,1.02,rail)
    m.box(x,y + .45,row + s * .42,span,.16,.044,orange)
    const board = new Face({kind:'column',x,y,z:row,w:span,h:1.06,d:.9,color:AMBER},s > 0 ? 4 : 5,m,decals)
    board.label('B-02',0,.55,3,.91)
    for (const k of [-1,1]) {
      board.label('hazard',k * (span / 2 - .87),.52,1.59,.82)
      const bx = x + k * w / 2
      m.beam([bx,y - 1.81,row],[bx - k * 1.86,y,row],.36,orange,.35)
      m.box(bx,y - .2,row,1.16,.47,1.23,rail)
      m.box(x + k * 4.1,y - .22,row,.99,.18,.42,INK)
      m.box(x + k * 4.1,y - .28,row,.82,.14,.43,light)
    }
    // Access catwalk and bolted ribs.
    for (let i = -6; i <= 6; i++) {
      const dx = x + i * 1.27
      m.box(dx,y + 1.69,row,.065,1.04,.064,rail)
      if (Math.abs(i) > 1 && Math.abs(i) < 6) m.box(dx,y + .52,row,.094,1,.91,orange)
    }
    for (const dh of [1.69,2.17]) m.box(x,y + dh,row,15.26,.061,.056,rail)
    const edge = x + s * w / 2
    m.box(edge,y + .45,z,.93,.97,d,orange)
    m.box(edge,y + .95,z,1.08,.13,d,AMBER)
    for (const k of [-1,1]) {
      m.beam([edge,y - 2.25,z + k * d / 2],[edge,y,z + k * .77],.25,AMBER,.28)
      m.box(edge,y + 2.33,z + k * d / 2,.16,.22,.16,RED)
    }
  }
  // Driver cabin above the east support, crossed cable stays and hoist block.
  const cab = x + w / 2, trolley = x + 1.94
  m.box(cab,y + 1.39,z,2.22,.33,2.32,rail)
  m.box(cab,y + 2.5,z,1.84,2.03,2.17,AMBER)
  m.box(cab,y + 2.77,z,1.9,1.16,2.23,0x21546c)
  m.box(cab,y + 3.62,z,2.15,.21,2.42,rail)
  for (const s of [-1,1]) {
    for (const k of [-1,1]) m.box(cab + s * .91,y + 2.7,z + k * 1.06,.105,1.45,.12,AMBER)
    m.box(cab,y + 2.76,z + s * 1.13,.079,1.17,.08,rail)
    m.box(trolley + s * .81,y + .87,z,.25,.31,d,STEEL)
    m.beam([trolley + s * .77,y,z],[trolley + s * .39,y - 2.48,z],.047,INK)
    m.beam([trolley + s * .49,y,z + .47],[trolley + s * .31,y - 2.43,z],.043,INK)
  }
  m.box(trolley,y + 1.06,z,2,.62,1.9,orange)
  m.box(trolley,y - 2.51,z,1.31,.6,.65,rail)
  const weight: Block = {kind:'column',x:trolley,y:y - 2.81,z,w:1.31,h:.6,d:.65,color:rail}
  for (const side of [4,5]) new Face(weight,side,m,decals).label('hazard',0,.3,1.19,.43)
  const hook: Point[] = [[trolley,y-2.8,z],[trolley,y-3.02,z],[trolley-.2,y-3.21,z],
    [trolley-.06,y-3.45,z],[trolley+.19,y-3.42,z],[trolley+.25,y-3.22,z]]
  for (let j = 1; j < hook.length; j++) m.beam(hook[j - 1],hook[j],.143,STEEL)
}

/** Dockside silhouettes outside the playable footprint. */
function shipLoader(m: Batch, x: number, z: number, size: number, dir: number, paint: number) {
  const p = (u: number, v: number, t = 0): Point => [x + dir * u * size, v * size, z + t * size]
  const strut = (a: Point, b: Point, width: number, color: number = paint) => m.beam(a,b,width * size,color)
  const slab = (u: number, v: number, w: number, h: number, d: number, color: number = paint) =>
    m.box(...p(u,v),w * size,h * size,d * size,color)
  for (const s of [-1,1]) {
    for (const k of [-1,1]) strut(p(s * 5,0,k * 2.5),p(s * 2.46,15,k * 2.5),.83)
    strut(p(s * 4.1,14.6),p(-.73,24.7),.54)
    strut(p(-.73,24.7),p(s > 0 ? 9 : -8,15.25),.14,INK)
    strut(p(-.73,24.7),p(18,17.5),.105,INK)
    strut(p(10 + s * .64,16),p(10 + s * .35,8.5),.1,INK)
    strut(p(s * 3.2,9,-2.5),p(s * 3.2,9,2.5),.41)
  }
  slab(0,14.75,18.7,1.34,5.6); slab(-6.4,16.6,4.7,2.7,4.1,STEEL)
  slab(2.8,13.61,2.7,1.69,3.4,INK); slab(10,8.21,3.7,.65,1.25,STEEL)
  strut(p(5,14.5),p(21,18),.49); strut(p(5,15.85),p(21,19.24),.31)
  for (let i = 0; i < 9; i++) {
    const u = 5 + i * 1.77, v = 14.55 + i * .376
    strut(p(u,v),p(u + 1.77,v + 1.55),.19)
  }
  slab(-.73,24.83,.41,.49,.42,0xff4d28)
}

function skyline(m: Batch) {
  const random = randomStream(703)
  // Freighter, bridge, radar mast, deck cargo. Its bow frames the north lane.
  const hull = 0x273849
  m.box(7,1.23,-53,57,6.1,10,hull)
  m.box(7,4.41,-53,57.2,.49,10.3,0xa14434)
  m.box(21,8.09,-53,8.9,7.12,7.4,0xacb7b8)
  m.box(21,11.29,-53,11.5,2.05,8.4,0x455869)
  m.box(21,12.39,-53,12.06,.27,8.6,PAINT)
  for (let i = -5; i <= 5; i++) m.box(21 + i,11.54,-48.78,.78,.62,.1,i%4 ? 0x20485c : AMBER)
  m.box(21,15.32,-53,.27,6,.35,STEEL)
  m.box(21,16,-53,3.2,.2,.36,STEEL)
  m.box(21,18.37,-53,.31,.31,.31,RED)
  for (let i = 0; i < 6; i++) {
    for (let k = 0; k < (i % 3 === 0 ? 2 : 1); k++) {
      m.box(-17.8 + i * 5.7,5.78 + k * 2.39,-52,5.62,2.29,2.47,[0x356b7c,0x9b4838,0x45546b][(i + k) % 3])
    }
  }
  shipLoader(m,-40,-49,1.07,1,0xa94735)
  shipLoader(m,40,-60,1.43,-1,0xbb5f3c)
  shipLoader(m,6,-82,.88,-1,STEEL)
  shipLoader(m,-56,7,1.25,1,0x45596d)
  shipLoader(m,41,45,1.25,-1,0x9e4734)
  shipLoader(m,-28,72,1.05,1,STEEL)
  for (let i = 0; i < 77; i++) {
    const angle = i * Math.PI * 2 / 77, range = random() * 39 + 70
    const x = Math.sin(angle) * range, z = Math.cos(angle) * range
    const h = 5 + random() ** 2 * 14, top = 0x586476
    m.box(x,h / 2,z,4 + random() * 13,h,8,top)
    if (i % 4 === 0) m.box(x,h + 1.5,z,4,3,4,STEEL)
    if (i % 9 === 0) {
      m.box(x - 2.4,12,z,1.35,24,1.35,STEEL)
      for (let j = 0; j < 3; j++) m.box(x - 2.4,23.4 - j * 2.1,z,1.39,.67,1.39,RED)
    }
  }
  // Quay lamps, outboard of the concrete perimeter (no level collision).
  for (const s of [-1,1]) {
    for (const z of [-23,0,23]) {
      const x = s * 24.8
      m.box(x,4.65,z,.16,9.3,.16,STEEL)
      m.beam([x,8.6,z],[x - s * 1.43,9.54,z],.15,STEEL)
      m.box(x - s * 1.61,9.52,z,.82,.28,1.39,INK)
      m.box(x - s * 1.76,9.41,z,.68,.18,1.24,0xffdb8a)
    }
  }
}

/** Thin, broken cloud shelves taper to a warm cut edge. */
function wisps(m: Batch) {
  const rng = randomStream(977)
  for (let i = 0; i < 48; i++) {
    const angle = Math.PI * 2 * rng(), y = 15 + rng() * 68, radius = 152 + rng() * 46
    const span = 6 + rng() * 46, height = .69 + rng() * 2.34
    const p = (s: number, t: number): Point => [Math.sin(angle) * radius + Math.cos(angle) * s,
      y + t, -Math.cos(angle) * radius + Math.sin(angle) * s]
    const color = y > 49 ? 0xcf7f89 : 0xffab82
    m.quad(p(-span / 2,0),p(span / 2,.32),p(.22 * span,height * .8),p(-.3 * span,height),color,1.29)
    m.quad(p(-.22*span,height*.61),p(.22*span,height*.8),p(.17*span,1.56*height),p(-.07*span,2.19*height),color)
  }
  // A small flock over the ship, beyond the sight lines.
  for (let i = 0; i < 9; i++) {
    const x = 5 + i * 1.89, y = 21 + Math.abs(4-i) + rng() * 1.74, z = -75 + rng() * 4
    for (const s of [-1,1]) m.tri([x,y,z],[x + s * .81,y + .37,z],[x + s * .27,y + .25,z],0x5f5266)
  }
}

/** Build once per level. No external assets, render hooks or per-frame updates. */
export function buildHarbor(scene: THREE.Scene, blocks: readonly Block[]): void {
  dusk(scene)
  apron(scene,blocks)
  const structures = new Batch(), horizon = new Batch(), clouds = new Batch(), signs = new Stencils()
  blocks.forEach((b,i) => blockGeometry(structures,signs,b,i))
  gantry(structures,signs)
  skyline(horizon)
  wisps(clouds)
  structures.addTo(scene,'Harbor / hard cover & gantry')
  horizon.addTo(scene,'Harbor / offshore terminal')
  signs.addTo(scene)
  clouds.addTo(scene,'Harbor / cirrus', { side: THREE.DoubleSide, fog: false })
}
