import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game, blank } from '../src/core/game'
import { Match, clock } from '../src/match/match'
import { PERF, defaults } from '../src/config/tuning'
import { RULES as R, duration } from '../src/config/rules'
function create(count = 3) {
  const g = new Game({ ...defaults })
  const m = new Match(g)
  m.start('hard', count)
  return { m, g, p: g.player, i: blank() }
}
test('补给锁定 15 秒，开战计时按人数变化，超时判负', () => {
  for (let c = 1; c <= 5; c++) {
    const { g, m, p, i } = create(c),
      poses = [p, ...g.targets].map((b) => b.pos.clone())
    i.fire = true
    i.y = 1
    for (let n = 0; n < 1350; n++) m.step(PERF.step, i)
    assert.deepEqual(
      [p, ...g.targets].map((b) => b.pos),
      poses,
    )
    assert.equal(g.stats.shots, 0)
    assert.equal(g.time, 0)
    assert.equal(m.phase, 'combat')
    assert.equal(m.remaining, 75 + 15 * c)
    assert.equal(m.buy('armor'), false)
    m.step(duration(c), i)
    assert.equal(m.reason, '行动超时')
    assert.equal(m.losses, 1)
    assert.equal(m.money, 2700)
  }
  assert.equal(clock(89.75), '01:30')
})
test('奖励不重复，枪械替换、护甲、存活继承、阵亡重置和上限', () => {
  const { m, g, p, i } = create()
  assert.equal(m.money, 800)
  assert.ok(!m.buy('smg'))
  assert.ok(m.buy('armor'))
  assert.ok(!m.buy('armor'))
  assert.ok(!m.buy('helmet'))
  m.step(15, i)
  g.stats.kills = 3
  for (const t of g.targets) t.hp = 0
  for (let j = 0; j < 100; j++) m.step(PERF.step, i)
  assert.equal(m.money, 4050)
  assert.equal(m.phase, 'settle')
  m.next()
  assert.equal(p.armor, true)
  assert.ok(m.buy('smg'))
  assert.ok(m.buy('rifle'))
  assert.ok(!p.owned.includes('smg'))
  assert.equal(p.gun, 'rifle')
  m.step(15, i)
  m.step(130, i)
  m.next()
  assert.equal(p.gun, 'rifle')
  assert.equal(p.armor, true)
  m.step(15, i)
  p.hp = 0
  for (let j = 0; j < 100; j++) m.step(PERF.step, i)
  assert.equal(m.reason, '阵亡')
  m.next()
  assert.deepEqual(p.owned, ['pistol', 'knife'])
  assert.equal(p.armor, false)
  m.credit(20000)
  assert.equal(m.money, R.cap)
})
test('九回合 5:4、战报累计、再开与 0:5', () => {
  const { g, m, p, i } = create(1)
  for (let r = 1; r <= 9; r++) {
    assert.equal(m.round, r)
    assert.equal(g.targets[0].gun, r === 1 ? 'pistol' : r < 4 ? 'smg' : 'sniper')
    m.step(15, i)
    if (r % 2) {
      g.targets[0].spawn(0, 24, Math.PI)
      g.targets[0].hp = 1
      g.player.pitch = 0
      i.fire = true
      m.step(PERF.step, i)
      i.fire = false
      assert.ok(!g.targets[0].alive)
    } else p.hp = 0
    for (let j = 0; j < 100; j++) m.step(PERF.step, i)
    assert.equal(m.phase, 'settle')
    m.step(R.intermission, i)
  }
  assert.deepEqual(
    [m.phase, m.wins, m.losses, m.total.kills, m.report.accuracy, m.report.heads],
    ['report', 5, 4, 5, 100, 100],
  )
  assert.ok('SABCD'.includes(m.report.grade))
  m.start('easy', 1)
  assert.equal(m.total.kills, 0)
  assert.equal(m.money, 800)
  assert.equal(m.round, 1)
  for (let j = 0; j < 5; j++) {
    m.step(15, i)
    m.step(90, i)
    m.next()
  }
  assert.equal(m.phase, 'report')
  assert.equal(m.losses, 5)
  assert.equal(m.report.grade, 'D')
})
