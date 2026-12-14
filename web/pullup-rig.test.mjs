import test from 'node:test'
import assert from 'node:assert/strict'
import { frame } from './src/movementRig.js'

test('pull-up keeps both grips fixed and clears the bar through the full cycle', () => {
  const hang = frame('pullup', 0)
  const top = frame('pullup', .5)
  const bar = hang.sides[1].wrist
  assert.ok(hang.sides[1].shoulder.distanceTo(bar) > .5849)
  assert.ok(top.chest.y >= bar.y)
  assert.ok(top.head.y - .16 > bar.y + .018)
  assert.deepEqual(frame('pullup', 1), hang)
  let last = hang
  for (let i = 1; i <= 1000; ++i) {
    const pose = frame('pullup', i / 1000)
    const rise = pose.hip.y - last.hip.y
    assert.ok(i <= 430 ? rise >= 0 : rise <= 0)
    if (pose.head.y + .04 >= bar.y) assert.ok(bar.z - pose.head.z > .14)
    pose.sides.forEach(({ shoulder, elbow, wrist, foot }, side) => {
      assert.deepEqual(wrist, hang.sides[side].wrist)
      assert.ok(Math.abs(shoulder.distanceTo(elbow) - .305) < 1e-6)
      assert.ok(Math.abs(elbow.distanceTo(wrist) - .28) < 1e-6)
      assert.ok(elbow.distanceTo(last.sides[side].elbow) < .01)
      assert.ok(foot.y > .1)
    })
    last = pose
  }
})
