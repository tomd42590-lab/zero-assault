import { specs } from './tuning'
import { GEAR } from './utility'
export const RULES = {
  goal: 5,
  buy: 15,
  base: 75,
  perEnemy: 15,
  start: 800,
  cap: 12000,
  frag: 300,
  win: 3000,
  loss: 1900,
  intermission: 3.6,
  armor: 650,
  helmet: 350,
}
export const duration = (opponents: number) => RULES.base + RULES.perEnemy * opponents
export const STOCK = {
  smg: { name: specs.smg.name, cost: specs.smg.cost, icon: 'smg', sub: '近距 · 高射速' },
  rifle: { name: specs.rifle.name, cost: specs.rifle.cost, icon: 'rifle', sub: '中距 · 全能' },
  sniper: { name: specs.sniper.name, cost: specs.sniper.cost, icon: 'sniper', sub: '远距 · 双镜' },
  armor: { name: '护甲', cost: RULES.armor, icon: 'armor', sub: '躯干减伤 25%' },
  helmet: { name: '头盔', cost: RULES.helmet, icon: 'helmet', sub: '头部减伤 25%' },
  ...GEAR,
}
export type Item = keyof typeof STOCK
export type Grade = 'S' | 'A' | 'B' | 'C' | 'D'
export const thresholds: [number, Grade][] = [
  [86, 'S'],
  [68, 'A'],
  [48, 'B'],
  [27, 'C'],
  [0, 'D'],
]
