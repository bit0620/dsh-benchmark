import assert from 'node:assert/strict'
import test from 'node:test'
import { slugify } from '../src/slugify.js'

test('lowercases and trims', () => {
  assert.equal(slugify('  Hello World  '), 'hello-world')
})

test('collapses punctuation', () => {
  assert.equal(slugify('Alpha+++Beta!!!'), 'alpha-beta')
})

test('keeps digits', () => {
  assert.equal(slugify('Version 2.0'), 'version-2-0')
})