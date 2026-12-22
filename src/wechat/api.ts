export type Pt = { identifier: number; clientX: number; clientY: number; pageX?: number; pageY?: number }
export type FingerEvent = { changedTouches: Pt[]; touches: Pt[] }
export type TouchHandler = (e: FingerEvent) => void
export type Info = {
  windowWidth: number
  windowHeight: number
  pixelRatio: number
  safeArea?: { left: number; right: number; top: number; bottom: number }
}
export interface MiniPlatform {
  createCanvas(): HTMLCanvasElement
  getWindowInfo?: () => Info
  getSystemInfoSync: () => Info
  getMenuButtonBoundingClientRect?: () => { left: number; right: number; top: number; bottom: number }
  onTouchStart: (f: TouchHandler) => void
  onTouchMove: (f: TouchHandler) => void
  onTouchEnd: (f: TouchHandler) => void
  onTouchCancel: (f: TouchHandler) => void
  onHide: (cb: () => void) => void
  onShow: (cb: () => void) => void
  onWindowResize?: (cb: () => void) => void
  setPreferredFramesPerSecond?: (fps: number) => void
  createWebAudioContext?: () => AudioContext
  getStorageSync: (k: string) => unknown
  setStorageSync: (k: string, v: unknown) => void
  vibrateShort?: (o: { type: 'light' | 'medium'; fail: () => void }) => void
  showModal?: (o: { title: string; content: string; showCancel: boolean }) => void
}
declare const wx: MiniPlatform
export const api = wx
