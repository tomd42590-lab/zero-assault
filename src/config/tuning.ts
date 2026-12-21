export const BODY = {
  hp: 100,
  radius: 0.31,
  height: 1.84,
  eye: 1.62,
  duckHeight: 1.22,
  duckEye: 1.03,
  speed: 5.65,
  walk: 0.46,
  crouch: 0.38,
  jump: 5.4,
  gravity: 15,
  step: 0.16,
  acceleration: 35,
  brake: 46,
  airControl: 6,
  eyeRate: 14,
}
export const AIM = {
  fov: 68,
  aimFov: 48,
  zoom: [28, 12],
  range: 100,
  stop: 0.15,
  settle: 0.19,
  recenter: 10,
  adsTime: 0.16,
  swap: 0.32,
  assistRadius: 0.065,
  slow: 0.62,
  autoDelay: 0.2,
  sway: 0.23,
  walk: 1.45,
  run: 3.6,
  air: 6,
  duck: 0.58,
  aim: 0.52,
  coneGrowth: 0.065,
  head: 4,
  torso: 1,
  limb: 0.6,
  armor: 0.75,
  back: 100,
  backArc: 0.45,
  knifeReach: 2.15,
}
export const INPUT = { stick: 47, dead: 0.075, touch: 2.18, mouse: 0.0024, gyro: 0.82, pitchLimit: 1.46 }
export const PERF = {
  step: 1 / 90,
  maxDt: 0.1,
  near: 0.038,
  far: 420,
  ratios: [1, 1.45, 2],
  floorRatio: 0.78,
  frameBudget: 1 / 50,
  resizeCooldown: 3.5,
  holes: [36, 80, 130],
  traces: 20,
  traceLife: 0.083,
  hitLife: 0.22,
  flashLife: 0.09,
}
export const GUNS = ['pistol', 'smg', 'rifle', 'sniper', 'knife'] as const
export type Gun = (typeof GUNS)[number]
export interface Spec {
  name: string
  label: string
  cost: number
  damage: number
  rpm: number
  clip: number
  reserve: number
  reload: number
  speed: number
  scatter: number
  kick: number
  pattern: number[]
}
// 前几个弹点向上，随后按每枪的固定增量左右摆动（角度制）。
export const specs: Record<Gun, Spec> = {
  knife: {
    name: '短刀',
    label: '短刀',
    cost: 0,
    damage: 40,
    rpm: 90,
    clip: 0,
    reserve: 0,
    reload: 0,
    speed: 1,
    scatter: 0,
    kick: 0,
    pattern: [0],
  },
  pistol: {
    name: '蜂鸟手枪',
    label: '蜂鸟',
    cost: 0,
    damage: 28,
    rpm: 400,
    clip: 12,
    reserve: 48,
    reload: 1.6,
    speed: 0.95,
    scatter: 0.22,
    kick: 0.94,
    pattern: [0, 0, 0.15, 0.27, -0.32, -0.43, -0.21, 0.42, 0.51],
  },
  smg: {
    name: '蝰蛇冲锋枪',
    label: '蝰蛇',
    cost: 1200,
    damage: 26,
    rpm: 800,
    clip: 30,
    reserve: 90,
    reload: 2,
    speed: 0.92,
    scatter: 0.34,
    kick: 0.52,
    pattern: [0, 0, 0, -0.16, -0.3, -0.26, 0.37, 0.52, 0.43, 0.28, -0.42, -0.54, -0.36],
  },
  rifle: {
    name: '游隼步枪',
    label: '游隼',
    cost: 2700,
    damage: 35,
    rpm: 600,
    clip: 30,
    reserve: 90,
    reload: 2.4,
    speed: 0.88,
    scatter: 0.16,
    kick: 0.82,
    pattern: [0, 0, 0.08, 0.18, 0.29, 0.41, -0.51, -0.57, -0.64, -0.4, 0.42, 0.65, 0.49],
  },
  sniper: {
    name: '长夜狙击枪',
    label: '长夜',
    cost: 4500,
    damage: 140,
    rpm: 40,
    clip: 5,
    reserve: 20,
    reload: 3.2,
    speed: 0.8,
    scatter: 2.8,
    kick: 3.7,
    pattern: [0, 0.1, -0.2],
  },
}
export type Placement = { x: number; y: number; scale: number; opacity: number }
export const FEEL = {
  // Percent settings adjust the input curve, never the weapon's maximum run speed.
  hip: ['腰射转向', 10, 240],
  zoom: ['开镜转向', 10, 240],
  vertical: ['上下灵敏度', 35, 175],
  gyroGain: ['陀螺仪灵敏度', 20, 250],
  stickGain: ['摇杆灵敏度', 55, 175],
  response: ['起停响应', 60, 160],
  smooth: ['转向平滑', 0, 100],
  bob: ['步伐晃动', 0, 120],
} as const
export type FeelKey = keyof typeof FEEL
export const PRESETS = {
  稳定: {
    hip: 0.81,
    zoom: 0.58,
    vertical: 0.78,
    gyroGain: 0.78,
    stickGain: 0.85,
    response: 0.92,
    smooth: 0.66,
    bob: 0.26,
  },
  均衡: { hip: 1, zoom: 0.72, vertical: 0.92, gyroGain: 1, stickGain: 1, response: 1.04, smooth: 0.32, bob: 0.62 },
  灵敏: {
    hip: 1.28,
    zoom: 0.94,
    vertical: 1,
    gyroGain: 1.18,
    stickGain: 1.32,
    response: 1.4,
    smooth: 0.1,
    bob: 0.5,
  },
} satisfies Record<string, Record<FeelKey, number>>
export const MOTION = {
  rise: 22,
  brake: 38,
  reverse: 33,
  snap: 0.035,
  maxSmoothing: 0.025,
  gait: 14,
  land: 0.043,
  landingRate: 15,
  zoomTime: 0.115,
  adsBob: 0.18,
}
export const defaults = {
  ...PRESETS.均衡,
  volume: 0.6,
  quality: 1,
  assist: true,
  auto: false,
  gyro: false,
  vibrate: true,
  debug: false,
  layout: {} as Record<string, Placement>,
}
export type Settings = typeof defaults
export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
export const RAD = Math.PI / 180
