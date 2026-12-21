export const TYPES = ['frag', 'flash', 'smoke'] as const
export type Grenade = (typeof TYPES)[number]
export const GEAR = {
  frag: { name: '手雷', cost: 300, icon: 'throw', sub: '3 秒 · 6 米', fuse: 3 },
  flash: { name: '闪光弹', cost: 200, icon: 'flash', sub: '最长 2.5 秒', fuse: 1.52 },
  smoke: { name: '烟雾弹', cost: 300, icon: 'smoke', sub: '遮蔽 15 秒', fuse: 1.65 },
}
export const THROW = {
  speed: 16,
  boost: 3.15,
  gravity: 13.5,
  step: 1 / 60,
  radius: 0.07,
  bounce: 0.34,
  friction: 0.63,
  fragRange: 6,
  damage: 90,
  flashRange: 18,
  blind: 2.5,
  smokeRadius: 3.8,
  smokeTime: 15,
  grow: 0.46,
  fade: 1.2,
  max: 6,
  aiChance: 0.24,
  aiRange: 22,
  aiCooldown: 5.5,
}
export const FEEDBACK = {
  critical: 30,
  beat: 0.9,
  hit: 0.65,
  kick: 21,
  kill: 38,
  feed: 3.6,
  streak: 1.7,
  names: ['', '', '双杀', '三杀', '四杀', '清场'],
}
