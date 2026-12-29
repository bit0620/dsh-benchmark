import test from 'node:test'
import assert from 'node:assert/strict'
import { readVote, summarizeVotes } from '../src/index.js'

test('plain and wrapped verdicts, punctuation and explanations', () => {
  for (const value of [' yes ', '\nYES\t', '“Yes”', '"YES."', '**Yes** because', '__yes__!', '‘_YeS_.’']) {
    assert.equal(readVote(value), 'yes')
  }
  for (const value of ['No', 'NO!', '‘NO’', 'No, detail', '`no`', '_no_', ' ** “No”', 'no: yes appeared elsewhere']) {
    assert.equal(readVote(value), 'no')
  }
})

test('preserve word boundaries across scripts and match underscore pairs', () => {
  for (const value of ['nobody', 'yesterday', 'yes1', 'noé', 'yes否', 'No٤', 'yes_',
    'no_foo', '_no__', '_no', '__yes_', '__yes__x', 'no__', 'no__2', 'answer: yes']) {
    assert.equal(readVote(value), null, value)
  }
})

test('word boundaries use whole code points, including supplementary letters and digits', () => {
  assert.equal(readVote('yes𐐀'), null)
  assert.equal(readVote('__no__𝟑'), null)
  assert.equal(readVote('yes🚀'), 'yes')
})

test('unreadable inputs cannot count as a yes or a no', () => {
  for (const value of ['', '    ', 'N/A', null, undefined, false, 1, { value: 'yes' }]) {
    assert.equal(readVote(value), null)
  }
  const votes = Object.freeze(['No', 'unknown', '_yes_', null, 'yes, with notes'])
  assert.deepEqual(summarizeVotes(votes), { yes: 2, readable: 3, share: 2 / 3, ignored: [2, 4] })
  assert.deepEqual(summarizeVotes(['no', '?']), { yes: 0, readable: 1, share: 0, ignored: [2] })
})

test('no usable votes is a scoring error, including empty input', () => {
  for (const values of [[], [null, '', 'unknown private message', '?']]) {
    assert.throws(() => summarizeVotes(values), { message: 'no readable verdicts' })
  }
})

test('ignore only the first 20 positions in diagnostics, but exclude every unreadable vote from scoring', () => {
  const votes = ['YES', ...Array(25).fill('n/a'), 'no']
  assert.deepEqual(summarizeVotes(votes), {
    yes: 1, readable: 2, share: 0.5, ignored: Array.from({ length: 20 }, (_, i) => i + 2),
  })
})
