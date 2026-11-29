import { TaskStore } from './store.js'

const [, , command, ...args] = process.argv
const store = new TaskStore(process.env.TASKS_FILE ?? '.tasks.json')

if (command === 'add') {
  const text = args[0]
  if (!text) {
    console.error('add needs a task text')
    process.exit(2)
  }
  process.stdout.write(`${JSON.stringify(await store.add(text))}\n`)
} else if (command === 'list') {
  process.stdout.write(`${JSON.stringify(await store.list())}\n`)
} else {
  console.error(`unknown command: ${command ?? '(none)'}`)
  process.exit(2)
}