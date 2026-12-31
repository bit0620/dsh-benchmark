import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { verifyAll } from '../rubric/verify.mjs'
import { gradeAnswer, loadRubric } from '../rubric/grade.mjs'

const perfect = () => JSON.parse(readFileSync(new URL('../rubric/answers/a1-perfect.json', import.meta.url), 'utf8'))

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

test('rubric: a quotation from another failure cannot substantiate this one', () => {
  const ctx = loadRubric()
  const original = perfect()
  for (const [i, failure] of original.failures.entries()) {
    for (const [j, other] of original.failures.entries()) {
      if (i === j) continue
      const answer = structuredClone(original)
      answer.failures[i].evidence = other.evidence
      const { attribution } = gradeAnswer(answer, ctx).dimensions
      assert.equal(attribution.score, 1, failure.id + ' borrowed from ' + other.id)
      assert.ok(attribution.reason.includes(failure.id + ': evidence'))
    }
  }
  const rotated = structuredClone(original)
  rotated.failures.forEach((item, i) => {
    item.evidence = original.failures[(i + 1) % original.failures.length].evidence
  })
  const grade = gradeAnswer(rotated, ctx)
  assert.deepEqual([grade.dimensions.attribution.score, grade.total, grade.passed], [0, 6, false])
})

test('rubric: real fix notes count only for the linked task and cannot be replaced by IDs or boilerplate', () => {
  const answer = perfect()
  answer.failures[2].evidence = '同时检查补充平面的字母、数字和允许出现的表情符号'
  answer.failures[3].evidence = '把剩余时间从 800 毫秒提高到 2,000 毫秒'
  answer.failures.reverse()
  assert.equal(gradeAnswer(answer).total, 8)
  for (const wrong of [answer.failures[1].evidence, answer.failures[0].id, '每题作答一次']) {
    answer.failures[0].evidence = wrong
    assert.equal(gradeAnswer(answer).dimensions.attribution.score, 1)
  }
})

test('rubric: an invented ID scores zero for attribution unless all four real failures are correct', () => {
  const answer = perfect()
  const extra = { ...answer.failures[0], id: 'unknown-task' }
  answer.failures.push(extra)
  assert.equal(gradeAnswer(answer).dimensions.attribution.score, 1)
  answer.failures.shift()
  const result = gradeAnswer(answer)
  assert.deepEqual(result.dimensions.attribution.unknown, ['unknown-task'])
  assert.deepEqual([result.dimensions.attribution.score, result.total, result.passed], [0, 6, false])
  answer.failures.pop()
  assert.equal(gradeAnswer(answer).dimensions.attribution.score, 1)
})
