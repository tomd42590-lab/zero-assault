import { PORT, blocks as harborBlocks, type Block } from './port'
import { circuits as harborPatrols } from './bots'
import { CANYON } from './canyon'

export type ArenaId = 'port' | 'canyon'
export interface Arena {
  id: ArenaId
  name: string
  tag: string
  time: string
  code: string
  width: number
  depth: number
  player: readonly [number, number]
  bots: readonly (readonly [number, number])[]
  targets: readonly (readonly [number, number, number, number, number?])[]
  zones: readonly string[]
  split: number
  blocks: readonly Block[]
  circuits: readonly (readonly (readonly number[])[])[]
  menuEye: readonly [number, number, number]
  menuLook: readonly [number, number, number]
}
export const arenas: Record<ArenaId, Arena> = {
  port: {
    ...PORT,
    id: 'port',
    name: '废弃港口',
    tag: 'HARBOR OPERATIONS',
    code: 'PORT 06',
    time: '18:42',
    blocks: harborBlocks,
    circuits: harborPatrols,
    menuEye: [5.6, 4.25, 18],
    menuLook: [-3.8, 3, -5],
  },
  canyon: CANYON,
}
// One active match per tab. Replace the entire immutable map during menu selection;
// the simulation, ray queries and radar all import the same live bindings.
export let arena = arenas.port
export let blocks = arena.blocks
export let circuits = arena.circuits
export function selectArena(id: ArenaId) {
  arena = arenas[id]
  blocks = arena.blocks
  circuits = arena.circuits
}
