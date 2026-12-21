import { blank, type Action } from '../core/game'
import { BODY, INPUT, RAD, clamp, type Settings } from '../config/tuning'

// Continuous at the dead zone and the walk/run threshold, with fixed endpoints.
export function stickCurve(raw: number, gain: number) {
  if (raw <= INPUT.dead) return 0
  if (raw >= 1) return 1
  const normalized = (raw - INPUT.dead) / (1 - INPUT.dead)
  const t = Math.pow(normalized, 1 / gain)
  const knee = 0.63
  if (t <= knee) return (t / knee) * BODY.walk
  const u = (t - knee) / (1 - knee),
    slope = (BODY.walk / knee) * (1 - knee)
  return BODY.walk + u * (slope + u * (1 - BODY.walk - slope))
}
type Hold = { role: string; x: number; y: number; el?: HTMLElement }
const keys: Record<string, Action> = {
  Space: 'jump',
  KeyC: 'crouch',
  ControlLeft: 'crouch',
  KeyR: 'reload',
  KeyQ: 'aim',
  Digit1: 'pistol',
  Digit2: 'smg',
  Digit3: 'rifle',
  Digit4: 'sniper',
  Digit5: 'knife',
}
export class Controls {
  state = blank()
  active = false
  editing = false
  holds = new Map<number, Hold>()
  down = new Set<string>()
  stickId = -1
  moveX = 0
  moveY = 0
  onMenu = (_action: string) => {}
  editButton = (_el: HTMLElement) => {}
  save = () => {}
  constructor(
    public surface: HTMLElement,
    public ring: HTMLElement,
    public settings: Settings,
  ) {
    surface.addEventListener('pointerdown', this.start)
    window.addEventListener('pointermove', this.move, { passive: false })
    window.addEventListener('pointerup', this.end)
    window.addEventListener('pointercancel', this.end)
    surface.addEventListener('lostpointercapture', this.end)
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !e.repeat) {
        this.onMenu('pause')
        return
      }
      if (!this.active || e.repeat) return
      this.down.add(e.code)
      this.axes()
      if (keys[e.code]) this.state.actions.push(keys[e.code])
      if (e.code === 'Tab') {
        this.onMenu('scores')
        e.preventDefault()
      }
    })
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code)
      this.axes()
    })
    window.addEventListener('contextmenu', (e) => e.preventDefault())
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'selectstart', 'dragstart'])
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false })
    document.addEventListener(
      'touchmove',
      (e) => {
        if (!(e.target as Element).closest?.('input[type="range"]')) e.preventDefault()
      },
      { passive: false },
    )
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement) this.reset()
    })
    window.addEventListener('devicemotion', (e) => {
      if (!this.active || !settings.gyro || location.protocol !== 'https:' || !e.rotationRate) return
      const r = e.rotationRate,
        t = clamp(e.interval || 16, 1, 50) * 0.001 * RAD * INPUT.gyro * settings.gyroGain,
        turn = screen.orientation?.angle ?? (window as Window & { orientation?: number }).orientation ?? 90
      const sign = turn === 270 || turn === -90 ? -1 : 1
      this.state.dx -= (r.beta || 0) * t * sign
      this.state.dy += (r.gamma || 0) * t * sign
    })
  }
  async enableGyro() {
    if (location.protocol !== 'https:' || !isSecureContext || typeof DeviceMotionEvent === 'undefined')
      return false
    try {
      const D = DeviceMotionEvent as typeof DeviceMotionEvent & { requestPermission?: () => Promise<string> }
      return !D.requestPermission || (await D.requestPermission()) === 'granted'
    } catch {
      return false
    }
  }
  axes() {
    const key = (k: string) => Number(this.down.has(k))
    const x = this.moveX + key('KeyD') - key('KeyA'),
      y = this.moveY + key('KeyW') - key('KeyS')
    const speed = (key('ShiftLeft') ? BODY.walk : 1) / Math.max(1, Math.hypot(x, y))
    this.state.x = x * speed
    this.state.y = y * speed
    this.state.fire = Array.from(this.holds.values()).some((h) => h.role.startsWith('fire'))
  }
  start = (e: PointerEvent) => {
    if (!this.active && !this.editing) return
    const el = (e.target as Element).closest<HTMLElement>('[data-act]') ?? undefined
    const x = e.clientX,
      y = e.clientY,
      id = e.pointerId
    let role = el?.dataset.act ?? ''
    if (this.editing) {
      if (!el || el.classList.contains('slot')) return
      role = 'edit'
      this.editButton(el)
    } else if (role === 'throw' && Array.from(this.holds.values()).some((h) => h.role === 'throw')) return
    else if (e.pointerType === 'mouse' && !role) {
      if (e.button === 2) {
        this.state.actions.push('aim')
        return
      }
      role = 'fireR'
      if (!document.pointerLockElement && this.surface.requestPointerLock)
        try {
          this.surface.requestPointerLock()?.catch(() => {})
        } catch {}
    } else if (!role) {
      if (x < innerWidth * 0.44 && this.stickId === -1) {
        role = 'stick'
        this.stickId = id
        this.ring.hidden = false
        this.ring.style.left = x + 'px'
        this.ring.style.top = y + 'px'
      } else role = 'look'
    }
    e.preventDefault()
    try {
      this.surface.setPointerCapture(id)
    } catch {}
    this.holds.set(id, { x, y, role, el })
    if (role === 'edit') return
    el?.classList.add('pressed')
    if (['pause', 'scores', 'shop', 'throw', 'cycle'].includes(role)) this.onMenu(role)
    else if (!['look', 'stick'].includes(role)) this.state.actions.push(role as Action)
    this.axes()
  }
  move = (e: PointerEvent) => {
    const h = this.holds.get(e.pointerId)
    if (this.active && document.pointerLockElement && e.pointerType === 'mouse') {
      this.state.dx += e.movementX * INPUT.mouse
      this.state.dy += e.movementY * INPUT.mouse
      return
    }
    if (!h) return
    e.preventDefault()
    const x = e.clientX - h.x,
      y = e.clientY - h.y
    if (h.role === 'stick') {
      const r = this.ring.clientWidth / 2 || INPUT.stick,
        d = Math.hypot(x, y) || 0.01,
        raw = clamp(d / r),
        m = stickCurve(raw, this.settings.stickGain)
      this.moveX = (x / d) * m
      this.moveY = (-y / d) * m
      this.axes()
      this.ring.firstElementChild!.setAttribute(
        'style',
        `transform:translate(${(x / d) * raw * r * 0.75}px,${(y / d) * raw * r * 0.75}px)`,
      )
    } else {
      h.x = e.clientX
      h.y = e.clientY
      if (h.role === 'edit' && h.el) {
        const r = this.surface.getBoundingClientRect(),
          p = this.settings.layout[h.el.dataset.act!],
          cx = (h.el.offsetWidth * p.scale) / 2 / r.width,
          cy = (h.el.offsetHeight * p.scale) / 2 / r.height
        p.x = clamp(p.x + x / r.width, cx, 1 - cx)
        p.y = clamp(p.y + y / r.height, cy, 1 - cy)
        apply(h.el, this.settings)
      } else if (h.role === 'look' || h.role.startsWith('fire') || h.role === 'throw') {
        this.state.dx += (x * INPUT.touch) / innerHeight
        this.state.dy += (y * INPUT.touch) / innerHeight
      }
    }
  }
  end = (e: PointerEvent) => {
    const h = this.holds.get(e.pointerId)
    if (!h) return
    this.holds.delete(e.pointerId)
    if (e.pointerId === this.stickId) {
      this.stickId = -1
      this.ring.hidden = true
      this.ring.firstElementChild!.removeAttribute('style')
      this.moveX = this.moveY = 0
    }
    if (!Array.from(this.holds.values()).some((b) => b.el === h.el)) h.el?.classList.remove('pressed')
    if (h.role === 'edit') this.save()
    if (h.role === 'throw') this.onMenu(e.type === 'pointerup' ? 'release' : 'cancel')
    this.axes()
  }
  reset() {
    this.holds.forEach((h) => h.el?.classList.remove('pressed'))
    this.holds.clear()
    this.down.clear()
    this.state = blank()
    this.stickId = -1
    this.moveX = this.moveY = 0
    this.ring.hidden = true
    this.ring.firstElementChild!.removeAttribute('style')
  }
}
export function apply(el: HTMLElement, s: Settings) {
  const p = s.layout[el.dataset.act!]
  if (!p) {
    el.removeAttribute('style')
    return
  }
  el.style.left = p.x * 100 + '%'
  el.style.top = p.y * 100 + '%'
  el.style.setProperty('--size', `${p.scale}`)
  el.style.opacity = String(p.opacity)
}
