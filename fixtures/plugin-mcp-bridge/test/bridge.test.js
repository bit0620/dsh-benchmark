import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import test from 'node:test'

import { createMcpClient } from '../src/bridge.js'
import { apply } from '../src/plugin.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const serverPath = path.join(root, 'src', 'mock-mcp-server.mjs')
const failingPath = path.join(root, 'src', 'failing-server.mjs')

function options(overrides = {}) {
  return {
    command: process.execPath,
    args: [serverPath],
    cwd: root,
    timeoutMs: 5000,
    ...overrides,
  }
}

function captureTool(overrides = {}) {
  let definition
  apply(
    {
      tools: {
        register(value) {
          definition = value
        },
      },
    },
    options(overrides),
  )
  return definition
}

test('registers mcp_echo with a required text field', () => {
  const tool = captureTool()
  assert.equal(tool.name, 'mcp_echo')
  assert.equal(tool.parameters.type, 'object')
  assert.deepEqual(tool.parameters.required, ['text'])
  assert.equal(tool.parameters.properties.text.type, 'string')
  assert.equal(typeof tool.execute, 'function')
})

test('plugin execute returns the echoed text', async () => {
  const tool = captureTool()
  assert.equal(await tool.execute({ text: 'hello bridge' }, {}), 'hello bridge')
})

test('plugin execute reports a server that fails to start', async () => {
  const tool = captureTool({ args: [failingPath] })
  await assert.rejects(
    () => tool.execute({ text: 'ignored' }, {}),
    /exited|failed to start/i,
  )
})

test('client lists the server tools', async () => {
  const client = await createMcpClient(options())
  try {
    const tools = await client.listTools()
    assert.deepEqual(
      tools.map(tool => tool.name),
      ['echo_text', 'sum_numbers', 'slow'],
    )
  } finally {
    await client.close()
  }
})

test('client calls a tool and returns its result', async () => {
  const client = await createMcpClient(options())
  try {
    const result = await client.callTool('sum_numbers', { a: 2, b: 40 })
    assert.deepEqual(result, {
      content: [{ type: 'text', text: '42' }],
      isError: false,
    })
  } finally {
    await client.close()
  }
})

test('client rejects a JSON-RPC error with the server message', async () => {
  const client = await createMcpClient(options())
  try {
    await assert.rejects(
      () => client.callTool('missing_tool', {}),
      /unknown tool: missing_tool/,
    )
  } finally {
    await client.close()
  }
})

test('client times out when the server never answers', async () => {
  const client = await createMcpClient(options({ timeoutMs: 150 }))
  try {
    await assert.rejects(
      () => client.callTool('slow', {}),
      /timed out/i,
    )
  } finally {
    await client.close()
  }
})

test('client reports a server that fails to start', async () => {
  await assert.rejects(
    () => createMcpClient(options({ args: [failingPath] })),
    /exited|failed to start/i,
  )
})

test('close can be called twice', async () => {
  const client = await createMcpClient(options())
  await client.close()
  await client.close()
})
