// 坐标以米计；Y 向上，北为 -Z。渲染、弹道、导航与碰撞共享此表。
export type Kind = 'wall' | 'container' | 'crate' | 'shed' | 'deck' | 'ramp' | 'column' | 'roof'
export type Block = { x: number; z: number; w: number; d: number; y: number; h: number; kind: Kind; color: number }
export const PORT = {
  width: 45,
  depth: 60,
  player: [0, 26],
  bots: [
    [0, -26],
    [-2.9, -26],
    [2.9, -26],
    [-5.8, -27],
    [5.8, -27],
  ],
  targets: [
    // x, z, 横向振幅, 频率
    [0, 15, 0, 0],
    [-4.6, 12, 1.9, 1.1],
    [4.8, 14, 0, 0],
    [0, -1, 2, 0.76],
    [-3, -13, 0, 0],
    [-14, 7, 0, 0],
    [13, 0, 1.6, 1.4],
    [19, -8, 0, 0, 2.8],
  ],
  crane: { x: 0, z: 2.5, width: 12.8, depth: 6, height: 9 },
  zones: ['集装箱巷', '吊车广场', '旧仓库'],
  split: 8,
} as const
const stone = 0x818b93,
  blue = 0x386880,
  teal = 0x2d8080,
  rust = 0xb85232,
  gold = 0xdc963e,
  zinc = 0x8b9ba2,
  wood = 0xb48556
const list: Block[] = []
function add(kind: Kind, x: number, z: number, w: number, d: number, h: number, color = stone, y = 0) {
  list.push({ kind, x, z, w, d, h, y, color })
}
function box(x: number, z: number, w = 2, d = 2, h = 1.4) {
  add('crate', x, z, w, d, h, wood)
}
function cargo(x: number, z: number, w: number, d: number, c: number, stack?: number) {
  add('container', x, z, w, d, 2.8, c)
  if (stack) add('container', x, z, w, d, 2.8, stack, 2.8)
}
for (const s of [-1, 1]) {
  add('wall', s * 22.9, 0, 0.8, 61, 3.6)
  add('wall', 0, s * 30.4, 45, 0.8, 3.6)
}
// 北侧泊位的横置货柜隔断两个出生区视线。
cargo(0, -21, 12, 2.6, teal, rust)
box(7.3, -20, 2, 2)
box(-7.4, -22, 1.8, 2, 1.1)
cargo(-11, 23, 7.8, 2.6, rust)
cargo(12, 24, 8, 2.6, blue)
box(6, 22, 2, 2, 1.15)
// 西巷：错位短拐角，Z=±8 处通向广场。
cargo(-9.1, 15.5, 2.6, 9, teal, gold)
cargo(-19, 18, 7, 2.6, blue, rust)
cargo(-15, 11.6, 7.5, 2.6, rust)
cargo(-20.5, 6, 2.6, 7, gold)
cargo(-9.4, 0, 2.6, 10, blue, teal)
cargo(-15.3, 1.5, 5, 2.6, teal)
cargo(-16.5, -6, 2.6, 8, rust, blue)
box(-20.6, -12, 3, 2, 1.8)
cargo(-9.6, -14, 2.6, 8, gold)
cargo(-15.6, -16, 6.2, 2.6, blue)
cargo(-19.8, -23, 2.6, 8, teal)
box(-12.6, -24, 2, 3)
// 中路保留一条长射线。四根龙门吊支柱可作为硬掩体。
const c = PORT.crane
for (const sx of [-1, 1])
  for (const sz of [-1, 1]) add('column', (sx * c.width) / 2, c.z + (sz * c.depth) / 2, 0.92, 0.92, c.height, gold)
box(-5.3, 6.4, 2.6, 2.6, 1.5)
box(4.6, 3.9, 2, 3.1, 1.05)
box(-4.5, -5, 3.4, 1.8, 1.8)
box(4.5, -11.7, 3.4, 3, 1.5)
box(-3.8, -16.5, 2.5, 2, 1.15)
// 东仓：南北各一扇大门，西墙开两个横向连通口；斜坡和夹层无高度缝隙。
for (const s of [-1, 1]) {
  add('shed', 10, s * 16, 4, 0.5, 6.4, zinc)
  add('shed', 20, s * 16, 5, 0.5, 6.4, zinc)
  add('shed', 14.75, s * 16, 5.5, 0.5, 2.7, zinc, 3.7)
  add('shed', 8.25, s * 13.5, 0.5, 4.5, 6.4, blue)
  add('shed', 8.25, s * 9, 0.5, 4.5, 3, blue, 3.4)
}
add('shed', 8.25, 0, 0.5, 13.5, 6.4, blue)
add('shed', 22.25, 0, 0.5, 32, 6.4, zinc)
add('roof', 15.25, 0, 14.7, 32.4, 0.35, blue, 6.4)
add('deck', 19, -7, 6, 17, 0.32, stone, 2.48)
add('ramp', 19, 6, 4.6, 9, 2.8, stone)
add('column', 16.45, -5, 0.6, 0.6, 2.48, gold)
add('column', 21.55, -14, 0.6, 0.6, 2.48, gold)
box(11, 4, 2, 3, 1.9)
box(14.6, -6, 2.2, 2.3, 1.2)
box(20, 19, 3, 2.3, 1.8)
export const blocks: readonly Block[] = list
