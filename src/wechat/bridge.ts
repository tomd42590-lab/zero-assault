// Compile-time bindings for the small subset of browser APIs used by Three and our texture painters.
// These exports are injected only into the WeChat bundle, not installed on GameGlobal.
import { api } from './api'

export const screenCanvas = api.createCanvas() // the first canvas must be on-screen
const listeners = new Set<() => void>()
export let innerWidth = 1,
  innerHeight = 1,
  devicePixelRatio = 1
export const inset = { left: 0, right: 0, top: 0, bottom: 0, capsule: 0 }
export function refreshSize() {
  const info = api.getWindowInfo?.() ?? api.getSystemInfoSync()
  const w = info.windowWidth,
    h = info.windowHeight,
    a = info.safeArea
  innerWidth = Math.max(1, w)
  innerHeight = Math.max(1, h)
  devicePixelRatio = Math.max(1, info.pixelRatio || 1)
  const valid =
    !!a && a.right <= w + 2 && a.bottom <= h + 2 && a.right - a.left > w * 0.6 && a.bottom - a.top > h * 0.6
  inset.left = valid ? Math.max(0, a.left) : 0
  inset.right = valid ? Math.max(0, w - a.right) : 0
  inset.top = valid ? Math.max(0, a.top) : 0
  inset.bottom = valid ? Math.max(0, h - a.bottom) : 0
  try {
    const cap = api.getMenuButtonBoundingClientRect?.()
    inset.capsule =
      cap && cap.left > w * 0.5 && cap.left < w && cap.bottom > 0 ? w - cap.left : Math.min(104, 0.22 * w)
  } catch {
    inset.capsule = Math.min(104, 0.22 * w)
  }
  for (const resize of listeners) resize()
}
// A facade keeps the native canvas unmodified (some runtimes expose read-only properties).
export function screenForThree() {
  const native = screenCanvas
  const facade = {
    get width() {
      return native.width
    },
    set width(w: number) {
      native.width = w
    },
    get height() {
      return native.height
    },
    set height(h: number) {
      native.height = h
    },
    style: {},
    addEventListener: (name: string, fn: EventListener) => native.addEventListener?.(name, fn),
    removeEventListener: (name: string, fn: EventListener) => native.removeEventListener?.(name, fn),
    getContext: (kind: string, options: WebGLContextAttributes) => {
      const ctx = native.getContext(kind, options)
      if (!ctx && kind === 'webgl2')
        throw new Error('无法创建 WebGL 2，请切换到支持 WebGL 2 的基础库、微信版本和真机')
      return ctx
    },
  }
  return facade as unknown as HTMLCanvasElement
}
function make(tag: string) {
  if (tag !== 'canvas') throw new Error(`不支持的离屏元素 ${tag}`)
  return api.createCanvas()
}
export const document = { createElement: make, createElementNS: (_ns: string, tag: string) => make(tag) }
export const window = {
  addEventListener: (kind: string, cb: () => void) => {
    if (kind === 'resize') listeners.add(cb)
  },
  AudioContext: api.createWebAudioContext
    ? function () {
        return api.createWebAudioContext!()
      }
    : undefined,
}
