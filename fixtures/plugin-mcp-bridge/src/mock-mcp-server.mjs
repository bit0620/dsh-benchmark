/**
 * A deterministic MCP-like server over stdio for the fixture.
 *
 * Transport: one JSON-RPC 2.0 message per line on stdin/stdout.
 * This is a small local stub, not a production MCP implementation.
 */
import readline from 'node:readline'

const tools = [
  {
    name: 'echo_text',
    description: 'Echo the supplied text back',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    name: 'sum_numbers',
    description: 'Return the sum of two numbers as text',
    inputSchema: {
      type: 'object',
      properties: {
        a: { type: 'number' },
        b: { type: 'number' },
      },
      required: ['a', 'b'],
    },
  },
  {
    name: 'slow',
    description: 'Never answers; used to test client timeouts',
    inputSchema: { type: 'object', properties: {} },
  },
]

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })

rl.on('line', line => {
  let message
  try {
    message = JSON.parse(line)
  } catch {
    return
  }
  if (!message || message.jsonrpc !== '2.0' || typeof message.method !== 'string') return

  const reply = result => send({ jsonrpc: '2.0', id: message.id, result })
  const fail = (code, text) => send({ jsonrpc: '2.0', id: message.id, error: { code, message: text } })

  switch (message.method) {
    case 'initialize':
      reply({
        protocolVersion: message.params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'mock-mcp', version: '1.0.0' },
      })
      break
    case 'notifications/initialized':
      break
    case 'tools/list':
      reply({ tools })
      break
    case 'tools/call': {
      const name = message.params?.name
      const args = message.params?.arguments ?? {}
      if (name === 'slow') break
      if (name === 'echo_text' && typeof args.text === 'string') {
        reply({ content: [{ type: 'text', text: args.text }], isError: false })
      } else if (name === 'sum_numbers' && typeof args.a === 'number' && typeof args.b === 'number') {
        reply({ content: [{ type: 'text', text: String(args.a + args.b) }], isError: false })
      } else {
        fail(-32602, `unknown tool: ${name}`)
      }
      break
    }
    default:
      fail(-32601, `method not found: ${message.method}`)
  }
})

process.stdin.on('end', () => process.exit(0))
