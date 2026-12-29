import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAnnotations } from '../src/index.js'

test('quoted comments contain commas, quotes, multilingual text and line breaks', () => {
  const input = '\uFEFFid,note\r\n1,"他说""你好"", then\r\nleft"\n2,"a\nb"\r\n'
  assert.deepEqual(parseAnnotations(input), [
    ['id', 'note'], ['1', '他说"你好", then\r\nleft'], ['2', 'a\nb']
  ])
})

test('empty records and trailing cells are distinct from missing records', () => {
  assert.deepEqual(parseAnnotations(''), [])
  assert.deepEqual(parseAnnotations('\uFEFF'), [])
  assert.deepEqual(parseAnnotations('\n \t,,\n\nx,'), [[''], [' \t', '', ''], [''], ['x', '']])
  assert.deepEqual(parseAnnotations('""'), [['']])
  assert.deepEqual(parseAnnotations('"""",\uFEFFok'), [['"', '\uFEFFok']])
})

test('bad quoting and unpaired carriage returns are rejected', () => {
  for (const input of ['"unfinished', 'abc"x', '"ok" ', '"a"x,b', 'a\rb', 'a\r', '"""']) {
    assert.throws(() => parseAnnotations(input), SyntaxError)
  }
  assert.deepEqual(parseAnnotations('"a\rb"'), [['a\rb']])
})

test('plain tabulation preserves leading zeroes in IDs', () => {
  assert.deepEqual(parseAnnotations('id,label\n007,ok'), [['id', 'label'], ['007', 'ok']])
})
