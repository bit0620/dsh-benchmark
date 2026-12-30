import test from 'node:test'
import assert from 'node:assert/strict'
import { verifyAll } from '../rubric/verify.mjs'
import { gradeAnswer, loadRubric } from '../rubric/grade.mjs'

test('rubric: 5 known answers + 3 mutations match expected scores and stay stable across repeats', () => {
  const result = verifyAll({ repeats: 3 })
  for (const row of result.rows) {
    assert.equal(row.stable, true, row.rel + ' should score identically on every repeat')
    assert.equal(row.match, true, `${row.rel}: got total ${row.total} pass=${row.passed}, want ${row.want.total} pass=${row.want.passed}`)
  }
  assert.equal(result.ok, true)
})

test('rubric: breaking one thing in the perfect answer lowers its score', () => {
  const { rows } = verifyAll({ repeats: 1 })
  const base = rows.find(row => row.rel === 'answers/a1-perfect.json')
  assert.equal(base.total, 8)
  assert.equal(base.passed, true)
  for (const row of rows.filter(item => item.rel.startsWith('mutations/'))) {
    assert.ok(row.total < base.total, `${row.rel} should score below ${base.total}`)
  }
  const m1 = rows.find(row => row.rel === 'mutations/m1-wrong-post-review-pass.json')
  assert.equal(m1.passed, false, 'a wrong number must fail the pass rule even at 7/8')
})

test('rubric: grader rejects non-object answers', () => {
  const ctx = loadRubric()
  assert.throws(() => gradeAnswer(null, ctx), /JSON object/)
  assert.throws(() => gradeAnswer([], ctx), /JSON object/)
})