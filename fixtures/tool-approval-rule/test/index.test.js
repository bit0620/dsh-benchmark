import assert from 'node:assert/strict'
import test from 'node:test'
import { decide } from '../src/index.js'

const request = { project: 'lab', action: 'publish', units: 10 }
const exact = { project: 'lab', action: 'publish', effect: 'allow' }
const ask = { project: 'lab', action: '*', effect: 'ask', minUnits: 10 }
const deny = { project: '*', action: 'publish', effect: 'deny' }

test('a broader deny beats a narrower grant and approval', () => {
  for (const rules of [[exact, ask, deny], [deny, exact], [ask, deny, exact]]) {
    const copy = structuredClone(rules)
    assert.equal(decide(request, rules), 'deny')
    assert.deepEqual(rules, copy)
  }
})

test('inclusive thresholds and precedence', () => {
  assert.equal(decide(request, [exact, ask]), 'ask')
  assert.equal(decide(request, [ask, exact]), 'ask')
  assert.equal(decide({ ...request, units: 9 }, [exact, ask]), 'allow')
  assert.equal(decide({ ...request, units: 0 }, [exact]), 'allow')
})

test('default to review, exact selectors are case sensitive', () => {
  assert.equal(decide(request, []), 'ask')
  assert.equal(decide({ ...request, project: 'Lab' }, [exact]), 'ask')
  assert.equal(decide({ ...request, action: 'publish_now' }, [exact]), 'ask')
  assert.equal(decide(request, [{ ...exact, project: '*', action: '*' }]), 'allow')
})
