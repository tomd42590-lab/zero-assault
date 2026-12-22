import { blank, type Action } from '../core/game'
import { stickCurve } from '../input/pointer'
import { INPUT, clamp, type Settings } from '../config/tuning'
import type { FingerEvent, MiniPlatform, Pt } from './api'

export type Control = Action | 'stick' | 'look' | 'throw' | 'noop'
export interface Button {
  x: number
  y: number
  w: number
  h: number
  role: Control
  press?: () => void
}
type Finger = { x: number; y: number; role: Control }
const xy = (pt: Pt) => [pt.clientX ?? pt.pageX ?? 0, pt.clientY ?? pt.pageY ?? 0]
export class TouchPad {
  readonly held = new Map<number, Finger>()
  state = blank()
  stick: { x: number; y: number; dx: number; dy: number } | null = null
  buttons: Button[] = []
  width = 0
  height = 0
  radius = 1
  playing = false
  throwEvent = (_action: 'throw' | 'release' | 'cancel') => {}
  constructor(
    platform: MiniPlatform,
    private settings: Settings,
  ) {
    platform.onTouchStart((e) => this.start(e))
    platform.onTouchMove((e) => this.move(e))
    platform.onTouchEnd((e) => this.end(e, false))
    platform.onTouchCancel((e) => this.end(e, true))
  }
  active(role: Control) {
    for (const h of this.held.values()) if (h.role === role) return true
    return false
  }
  private syncFire() {
    this.state.fire = this.active('fireL') || this.active('fireR')
  }
  private start(e: FingerEvent) {
    for (const pt of e.changedTouches) {
      const id = pt.identifier
      if (this.held.has(id)) continue
      const [x, y] = xy(pt)
      const hit = this.buttons.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)
      if (hit?.press) {
        hit.press()
        return
      } // A page change retires the old hit regions immediately.
      if (!this.playing) continue
      const role = hit?.role ?? (x < this.width * 0.44 && !this.stick ? 'stick' : 'look')
      if (role === 'noop' || (role === 'throw' && this.active('throw'))) continue
      this.held.set(id, { x, y, role })
      if (role === 'stick') this.stick = { x, y, dx: 0, dy: 0 }
      else if (role === 'throw') this.throwEvent('throw')
      else if (role !== 'look') this.state.actions.push(role)
      this.syncFire()
    }
  }
  private move(e: FingerEvent) {
    for (const pt of e.changedTouches ?? e.touches) {
      const h = this.held.get(pt.identifier)
      if (!h) continue
      const [x, y] = xy(pt),
        dx = x - h.x,
        dy = y - h.y
      if (h.role === 'stick' && this.stick) {
        const len = Math.hypot(dx, dy) || 0.001,
          raw = clamp(len / this.radius),
          amount = stickCurve(raw, this.settings.stickGain)
        this.stick.dx = (dx / len) * raw
        this.stick.dy = (dy / len) * raw
        this.state.x = (dx / len) * amount
        this.state.y = (-dy / len) * amount
      } else if (['look', 'fireL', 'fireR', 'throw'].includes(h.role)) {
        this.state.dx += (dx * INPUT.touch) / this.height
        this.state.dy += (dy * INPUT.touch) / this.height
        h.x = x
        h.y = y
      }
    }
  }
  private end(e: FingerEvent, cancelled: boolean) {
    if (cancelled && !e.changedTouches?.length) {
      this.clearTouches()
      return
    }
    for (const pt of e.changedTouches) {
      const h = this.held.get(pt.identifier)
      if (!h) continue
      this.held.delete(pt.identifier)
      if (h.role === 'stick') {
        this.stick = null
        this.state.x = this.state.y = 0
      }
      if (h.role === 'throw') this.throwEvent(cancelled ? 'cancel' : 'release')
      if (cancelled && !this.active(h.role)) this.state.actions = this.state.actions.filter((a) => a !== h.role)
    }
    this.syncFire()
  }
  private clearTouches() {
    if (this.active('throw')) this.throwEvent('cancel')
    this.held.clear()
    this.stick = null
    this.state = blank()
  }
  reset() {
    this.clearTouches()
    this.buttons = []
    this.playing = false
  }
}
