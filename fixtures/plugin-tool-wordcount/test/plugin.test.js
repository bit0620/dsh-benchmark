import assert from 'node:assert/strict'
import test from 'node:test'
import { apply } from '../dsh-wordcount-plugin/index.js'

function captureTool() {
  let definition
  apply({
    tools: {
      register(value) {
        definition = value
      },
    },
  })
  return definition
}

test('registers word_count with a required text field', () => {
  const tool = captureTool()
  assert.equal(tool.name, 'word_count')
  assert.equal(tool.parameters.type, 'object')
  assert.deepEqual(tool.parameters.required, ['text'])
  assert.equal(tool.parameters.properties.text.type, 'string')
})

test('counts whitespace-separated words and characters', async () => {
  const tool = captureTool()
  const value = await tool.execute({ text: 'hello world' }, {})
  assert.deepEqual(value, { words: 2, characters: 11 })
})

test('handles extra whitespace without counting empty words', async () => {
  const tool = captureTool()
  const value = await tool.execute({ text: '  one\ttwo\nthree  ' }, {})
  assert.deepEqual(value, { words: 3, characters: 17 })
})