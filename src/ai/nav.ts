import { Vector3 as V } from 'three'
import { arena, type Arena } from '../config/arenas'
import type { Block } from '../config/port'
import { BODY, clamp } from '../config/tuning'
import { clearAt, hasSight, overlaps, top } from '../core/space'

const cache = new WeakMap<Arena, ReturnType<typeof navigation>>()
function current() {
  let nav = cache.get(arena)
  if (!nav) {
    nav = navigation(arena)
    cache.set(arena, nav)
  }
  return nav
}
export function route(from: V, destination: V) {
  return current().route(from, destination)
}
export function cover(from: V, threat: V) {
  return current().cover(from, threat)
}
function navigation(map: Arena) {
  const blocks = map.blocks
  const ramp = blocks.find((b) => b.kind === 'ramp')!
  const deck = blocks.find((b) => b.kind === 'deck')!
  const height = deck.y + deck.h
  const low = ramp.z + ramp.d / 2,
    high = ramp.z - ramp.d / 2
  const foot = new V(ramp.x, 0, low),
    crest = new V(ramp.x, height, high)
  const obstacles = blocks.filter((b) => b.y < BODY.height && b.kind !== 'wall')
  const radius = BODY.radius,
    margin = radius + 0.24,
    eps = 1e-6
  const halfX = map.width / 2,
    halfZ = map.depth / 2
  const inside = (p: V, r: number) => Math.abs(p.x) <= halfX - r && Math.abs(p.z) <= halfZ - r
  const walkable = (p: V, r: number) => inside(p, r) && clearAt(p, BODY.height, r)

  // Exact swept disc vs axis-aligned footprints. The two axis tests and the
  // line-normal test reject separated boxes; rounded corner caps need endpoints.
  function visible(a: V, b: V, r: number) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      ax = Math.abs(dx),
      az = Math.abs(dz)
    const left = Math.min(a.x, b.x) - r,
      right = Math.max(a.x, b.x) + r
    const north = Math.min(a.z, b.z) - r,
      south = Math.max(a.z, b.z) + r
    const pad = Math.sqrt(dx * dx + dz * dz) * r
    for (const block of obstacles) {
      const { x, z, w, d } = block
      if (x + w / 2 <= left || x - w / 2 >= right || z + d / 2 <= north || z - d / 2 >= south) continue
      if (block === ramp && Math.min(a.z, b.z) >= low) continue
      if (Math.abs((x - a.x) * dz - (z - a.z) * dx) >= (w * az + d * ax) / 2 + pad) continue
      // Only the physical-radius fallback can begin within a rounded corner's
      // bounding square. Normally both endpoints have extra clearance already.
      if (r <= radius && (ax || az)) {
        const cx = clamp(a.x, x - w / 2, x + w / 2) - a.x,
          cz = clamp(a.z, z - d / 2, z + d / 2) - a.z
        const ex = clamp(b.x, x - w / 2, x + w / 2) - b.x,
          ez = clamp(b.z, z - d / 2, z + d / 2) - b.z
        if (
          (cx * cx + cz * cz > eps && cx * dx + cz * dz <= 0) ||
          (ex * ex + ez * ez > eps && ex * dx + ez * dz >= 0)
        )
          continue
      }
      return false
    }
    return true
  }

  interface Edge {
    to: number
    cost: number
  }
  interface Graph {
    nodes: V[]
    edges: Edge[][]
  }
  let cached: Graph | undefined

  // Static visibility graph, generated only when a direct walk is obstructed.
  // Corners use generous steering margins; narrow gaps keep the physical radius.
  function network(): Graph {
    if (cached) return cached
    const nodes: V[] = []
    for (const b of obstacles) {
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          for (const offset of [margin + 0.1, margin, radius + 0.08, radius + 0.03]) {
            const p = new V(b.x + sx * (b.w / 2 + offset), 0, b.z + sz * (b.d / 2 + offset))
            if (!walkable(p, Math.min(offset, margin))) continue
            if (!nodes.some((q) => q.distanceToSquared(p) < 0.04)) nodes.push(p)
            break
          }
        }
    }
    const edges: Edge[][] = nodes.map(() => [])
    for (let i = 0; i < nodes.length; i++)
      for (let j = 0; j < i; j++) {
        const a = nodes[i],
          b = nodes[j],
          length = a.distanceTo(b)
        if (length > 17) continue
        const wide = visible(a, b, margin)
        if (!wide && !visible(a, b, radius)) continue
        const cost = length + (wide ? 0 : 1.8)
        edges[i].push({ to: j, cost })
        edges[j].push({ to: i, cost })
      }
    return (cached = { nodes, edges })
  }

  // Attach the two temporary endpoints, then run A* over the small static graph.
  // A linear open-set scan is sufficient here (~130 corners), no heap allocations.
  function ground(a: V, b: V): V[] {
    if (a.distanceToSquared(b) < eps * eps) return []
    if (visible(a, b, margin) || visible(a, b, radius)) return [b.clone()]
    const { nodes, edges } = network(),
      n = nodes.length
    const g = new Float64Array(n).fill(Infinity),
      h = new Float64Array(n)
    const parent = new Int16Array(n).fill(-1),
      closed = new Uint8Array(n)
    let best = Infinity,
      last = -1,
      closest = -1
    for (let i = 0; i < n; i++) {
      const p = nodes[i]
      h[i] = b.distanceTo(p)
      if (visible(a, p, margin)) g[i] = a.distanceTo(p)
      else if (visible(a, p, radius)) g[i] = a.distanceTo(p) + 1.8
    }
    while (true) {
      let i = -1,
        score = best
      for (let j = 0; j < n; j++) {
        if (!closed[j] && g[j] + h[j] < score) {
          i = j
          score = g[j] + h[j]
        }
      }
      if (i < 0) break
      closed[i] = 1
      if (closest < 0 || h[i] < h[closest]) closest = i
      const wide = visible(nodes[i], b, margin)
      if (wide || visible(nodes[i], b, radius)) {
        const cost = score + (wide ? 0 : 1.8)
        if (cost < best) {
          best = cost
          last = i
        }
      }
      for (const edge of edges[i]) {
        const next = edge.to,
          cost = g[i] + edge.cost
        if (cost < g[next]) {
          g[next] = cost
          parent[next] = i
        }
      }
    }
    const path = last < 0 ? [] : [b.clone()]
    for (let i = last < 0 ? closest : last; i >= 0; i = parent[i]) path.push(nodes[i].clone())
    path.reverse()
    if (path[0]?.distanceToSquared(a) < eps * eps) path.shift()
    return path
  }

  // Project obstructed goals onto nearby free faces instead of aiming into solid
  // containers. Standing below the deck is distinct from standing on its surface.
  function project(p: V) {
    const q = new V(clamp(p.x, -halfX + radius, halfX - radius), 0, clamp(p.z, -halfZ + radius, halfZ - radius))
    if (p.y > height / 2 && overlaps(deck, q.x, q.z, radius)) {
      q.y = height
      if (clearAt(q, BODY.height)) return q
      q.y = 0
    }
    if (q.z < low && q.z >= high && overlaps(ramp, q.x, q.z, radius)) {
      q.y = top(ramp, q.z)
      if (clearAt(q, BODY.height)) return q
      q.y = 0
    }
    if (walkable(q, radius)) return q
    let best = Infinity,
      dest = q
    function offer(x: number, z: number) {
      const candidate = new V(x, 0, z),
        cost = candidate.distanceToSquared(q)
      if (cost < best && walkable(candidate, radius)) {
        best = cost
        dest = candidate
      }
    }
    for (const b of obstacles) {
      if (!overlaps(b, q.x, q.z, radius)) continue
      const w = b.w / 2 + radius + 0.025,
        d = b.d / 2 + radius + 0.025
      for (const s of [-1, 1]) {
        offer(b.x + s * w, q.z)
        offer(q.x, b.z + s * d)
      }
    }
    for (const node of network().nodes) offer(node.x, node.z)
    return dest
  }

  function level(p: V) {
    return p.y < eps ? 0 : p.y >= height - eps ? 2 : 1
  }

  /** Feet in, independent ordered waypoints out. The deck and the ramp are
   * convex walkable regions; their only ground connection is the low end. */
  function route(from: V, destination: V): V[] {
    const a = project(from),
      b = project(destination),
      start = level(a),
      goal = level(b)
    if (start === 0 && goal === 0) return ground(a, b)
    const path: V[] = []
    const push = (p: V) => {
      if ((path[path.length - 1] ?? from).distanceToSquared(p) > eps * eps) path.push(p.clone())
    }
    if (start < goal) {
      if (start === 0) path.push(...ground(a, foot))
      if (goal === 2) push(crest)
    } else if (start > goal) {
      if (start === 2) push(crest)
      if (goal === 0) {
        push(foot)
        path.push(...ground(foot, b))
        return path
      }
    }
    push(b)
    return path
  }

  let shelterSpots: V[] | undefined
  function shelters() {
    if (shelterSpots) return shelterSpots
    const choices: V[] = []
    function add(b: Block, side: number, alongX: boolean) {
      const span = alongX ? b.w : b.d,
        normal = (alongX ? b.d : b.w) / 2 + margin
      const count = Math.ceil(span / 1.7)
      for (let i = 0; i < count; i++) {
        const along = ((i + 0.5) / count - 0.5) * span
        const p = new V(b.x + (alongX ? along : side * normal), 0, b.z + (alongX ? side * normal : along))
        if (walkable(p, radius + 0.08)) choices.push(p)
      }
    }
    for (const b of obstacles) {
      if (b.h < BODY.eye || b === ramp) continue
      for (const s of [-1, 1]) {
        add(b, s, true)
        add(b, s, false)
      }
    }
    return (shelterSpots = choices)
  }

  /** Nearby standing cover. Test the silhouette from the threat's eye, then
   * reject deceptively close spots on the far side of a long wall. */
  function cover(from: V, threat: V): V | null {
    if (from.y > BODY.step) return null
    const eye = threat.clone().setY(threat.y + BODY.eye),
      sample = new V()
    const nearby = shelters().filter((p) => from.distanceToSquared(p) < 100)
    nearby.sort((a, b) => from.distanceToSquared(a) - from.distanceToSquared(b))
    let best = 11,
      choice: V | null = null
    for (const p of nearby) {
      if (from.distanceToSquared(p) >= best * best) break
      const dx = p.x - eye.x,
        dz = p.z - eye.z,
        width = 0.39 / Math.max(0.1, Math.hypot(dx, dz))
      if (
        hasSight(eye, sample.copy(p).setY(BODY.eye)) ||
        hasSight(eye, sample.setY(BODY.height - 0.02)) ||
        hasSight(eye, sample.setY(BODY.eye * 0.72)) ||
        hasSight(eye, sample.set(p.x + dz * width, 1.13, p.z - dx * width)) ||
        hasSight(eye, sample.set(p.x - dz * width, 1.13, p.z + dx * width))
      )
        continue
      const path = ground(from, p)
      if (path.length && !path[path.length - 1].equals(p)) continue
      let cost = 0,
        prev = from
      for (const step of path) {
        cost += step.distanceTo(prev)
        prev = step
      }
      if (cost < best) {
        best = cost
        choice = p
      }
    }
    return choice?.clone() ?? null
  }
  return { route, cover }
}
