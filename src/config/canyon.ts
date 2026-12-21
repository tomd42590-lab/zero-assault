import type { Block, Kind } from './port'

// Red Gorge / 02. North is -Z. The bypass on the west is open to the sky;
// the east switch room has a short interior cross-route and two open ends.
const concrete = 0xc6b39a,
  slate = 0x405469,
  orange = 0xce5923,
  rock = 0xb96644,
  teal = 0x208891
const objects: Block[] = []
function add(kind: Kind, x: number, z: number, w: number, d: number, h: number, color: number, y = 0) {
  objects.push({ kind, x, z, w, d, h, color, y })
}
function module(x: number, z: number, w: number, d: number, h: number, color = concrete) {
  add('shed', x, z, w, d, h, color)
}
function battery(x: number, z: number, w = 2, d = 2, h = 1.38) {
  add('crate', x, z, w, d, h, slate)
}
for (const s of [-1, 1]) {
  add('wall', s * 25.4, 0, 0.8, 55, 2.65, concrete)
  add('wall', 0, s * 27.4, 50, 0.8, 2.65, concrete)
}
// Central turbine housing and north substation: no direct sight between the spawns.
module(2, 0, 7, 7, 5.35, teal)
module(0, -17.5, 10, 3, 3.75, concrete)
battery(5.8, -18.2, 1.5, 2.6)
battery(-7, -17, 2.7, 2, 2.2)
battery(5.9, 7.4, 2.4, 2.65, 1.18)
battery(4.4, -8.1, 3.3, 2.15, 1.85)
battery(-2.3, -10.9, 2.8, 1.6, 1.14)
battery(7.9, 17, 2.3, 2.4, 1.7)
// One continuous exposed service bridge. Its floor and the underpass share XZ.
add('deck', -5.8, -2, 4.8, 14, 0.35, slate, 2.75)
add('ramp', -5.8, 10, 4.8, 10, 3.1, slate)
for (const x of [-7.75, -3.85]) for (const z of [-8.5, 4.45]) add('column', x, z, 0.64, 0.68, 2.75, orange)
// Orange steel pipe carriers frame the southern entrance and the far choke.
for (const z of [11, -12.5]) {
  for (const x of [-10, 10]) add('column', x, z, 1.05, 1.05, 7.6, orange)
  // Overhead cooling lines also deflect grenades and block shots.
  for (const y of [5.775, 6.675]) add('roof', 0, z, 21, 0.69, 0.65, orange, y)
}
// West: switchback route through stepped sandstone buttresses. Channel at z=+/-6.
for (const [x, z, w, d, h] of [
  [-15.9, 19.4, 8.2, 3.2, 4.2],
  [-21.6, 9, 6.8, 6.2, 6.2],
  [-13, 7.8, 3.6, 5.3, 3.35],
  [-15.8, -1.7, 8.5, 4.1, 4.6],
  [-21, -10, 5.3, 4, 5.5],
  [-12.7, -15, 4.2, 7.1, 5.1],
  [-20.5, -20, 5.5, 3.6, 3.8],
])
  add('container', x, z, w, d, h, rock)
battery(-10.3, 20.2, 2.2, 1.7)
battery(-22.5, -0.8, 2.2, 3.3, 1.5)
battery(-12, -8.6, 1.8, 1.8, 1.26)
// East: turbine hall. Side windows are traversable below the headers.
for (const s of [-1, 1]) {
  module(12.3, s * 10.5, 3.6, 0.62, 6, concrete)
  module(21.15, s * 10.5, 4.3, 0.62, 6, teal)
  add('shed', 16.55, s * 10.5, 4.9, 0.62, 2.4, teal, 3.6)
  module(10.85, s * 7, 0.7, 6.5, 6, concrete)
  module(22.95, s * 6.6, 0.7, 7.2, 6, concrete)
}
add('shed', 10.85, 0, 0.7, 7.5, 2.55, concrete, 3.45)
add('shed', 22.95, 0, 0.7, 6, 2.55, teal, 3.45)
add('roof', 16.9, 0, 13, 21.8, 0.35, slate, 6)
module(17.7, -1, 3.2, 4, 3.1, orange)
battery(13.4, 3.7, 2, 2, 1.05)
battery(21, 6.6, 1.8, 2.2)
module(17.8, 18.5, 7, 3.5, 3.8, teal)
module(15.4, -18, 6.5, 3.7, 3.7, teal)
battery(20, -15.6)
battery(11.4, 22, 2.5, 2.6, 1.3)
export const CANYON = {
  id: 'canyon',
  name: '赤峡电站',
  code: 'GRID 02',
  time: '10:16',
  tag: 'RED GORGE',
  width: 50,
  depth: 54,
  player: [0, 23],
  bots: [
    [0, -23],
    [-3.8, -23],
    [4, -23],
    [-7.8, -23.7],
    [7.6, -23.7],
  ],
  zones: ['断崖小径', '涡轮中庭', '变电机房'],
  split: 10.4,
  targets: [
    [0, 13, 0, 0],
    [4.6, 14, 1.9, 1.3],
    [-2.5, 7.2, 0, 0],
    [1.6, 5.2, 1.7, 0.78],
    [-16, 4, 1.55, 0.88],
    [15, 0, 0, 0],
    [7.9, -6, 0, 0],
    [-5.8, -3, 0, 0, 3.1],
  ],
  circuits: [
    [
      [-6.7, -20],
      [-5.8, -12],
      [-5.8, 1],
      [-2.6, 8],
      [0, 22],
    ],
    [
      [-16.4, -18],
      [-16, -7],
      [-21, 3],
      [-16, 13],
      [-7, 22],
    ],
    [
      [9, -21],
      [16.5, -13],
      [14.8, -1],
      [16.5, 13],
      [9, 21],
    ],
    [
      [-8.7, -14],
      [-9.4, -2],
      [-9.1, 15],
      [-5.8, 1, 3.1],
      [-3, 19],
    ],
    [
      [8.2, -15],
      [7.8, -6],
      [9, 5],
      [3.8, 12],
      [2, 21],
    ],
  ],
  blocks: objects,
  menuEye: [-1, 4.1, 22],
  menuLook: [2, 3.6, 1],
} as const
