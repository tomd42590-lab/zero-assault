import { blocks, arena } from '../config/arenas'
import { Vector3 as V } from 'three'
import { dir, wallRay } from '../core/space'
import { RAD } from '../config/tuning'
import { SENSE } from '../config/bots'
import type { Game } from '../core/game'

const size = 220,
  unit = 3.5
export class Radar {
  map = document.createElement('canvas')
  ctx
  next = -1
  private loaded = arena
  constructor(public canvas: HTMLCanvasElement) {
    this.canvas.width = this.canvas.height = this.map.width = this.map.height = size
    this.ctx = this.canvas.getContext('2d')!
    this.rebuild()
  }
  private rebuild() {
    this.next = -1
    this.loaded = arena
    const m = this.map.getContext('2d')!
    m.resetTransform()
    m.clearRect(0, 0, size, size)
    m.translate(size / 2, size / 2)
    m.scale(unit, unit)
    m.fillStyle = '#08141dd9'
    m.fillRect(-32, -32, 64, 64)
    for (const b of blocks) {
      if (b.y > 0) continue
      m.fillStyle = b.kind === 'ramp' ? '#427579' : '#647784'
      m.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
    }
    m.strokeStyle = '#c9dfe6aa'
    m.lineWidth = 0.4
    m.strokeRect(-arena.width / 2, -arena.depth / 2, arena.width, arena.depth)
  }
  draw(g: Game) {
    this.canvas.hidden = g.training
    if (g.training) return
    if (this.loaded !== arena) this.rebuild()
    if (this.next > g.time && this.next - g.time < 0.2) return
    this.next = g.time + 0.08
    const c = this.ctx,
      p = g.player
    c.drawImage(this.map, 0, 0)
    c.save()
    c.translate(size / 2, size / 2)
    c.scale(unit, unit)
    function cone(x: number, z: number, yaw: number, r: number, angle: number, col: string) {
      c.save()
      c.translate(x, z)
      c.rotate(yaw - Math.PI / 2)
      c.fillStyle = col
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, r, -angle, angle)
      c.closePath()
      c.fill()
      c.restore()
    }
    cone(p.pos.x, p.pos.z, p.yaw, 15, 0.86, '#cbfd5149')
    cone(p.pos.x, p.pos.z, p.yaw, 3.7, 0.44, '#ceff4e')
    c.fillStyle = '#d7ff67'
    c.beginPath()
    c.arc(p.pos.x, p.pos.z, 1.56, 0, Math.PI * 2)
    c.fill()
    for (const [id, mark] of g.contacts) {
      if (mark.until < g.time) continue
      c.lineWidth = 0.92
      c.strokeStyle = c.fillStyle = mark.seen ? '#ff6745' : '#ffc172'
      c.beginPath()
      c.arc(mark.pos.x, mark.pos.z, mark.seen ? 1.72 : 2.3, 0, Math.PI * 2)
      mark.seen ? c.fill() : c.stroke()
    }
    if (g.settings.debug && g.squad)
      for (const brain of g.squad.bots) {
        const b = brain.body
        if (!b.alive) continue
        const o = b.origin(),
          d = new V()
        c.beginPath()
        c.moveTo(o.x, o.z)
        for (let i = -10; i <= 10; i++) {
          dir(b.yaw + (i * SENSE.fov * RAD) / 20, 0, d)
          const r = wallRay(o, d, SENSE.range)
          c.lineTo(o.x + d.x * r, o.z + d.z * r)
        }
        c.closePath()
        c.fillStyle = '#ff6f4544'
        c.fill()
        c.fillStyle = '#fff'
        c.font = 'bold 3.2px sans-serif'
        c.fillText(brain.state, b.pos.x, b.pos.z)
      }
    c.restore()
  }
}
