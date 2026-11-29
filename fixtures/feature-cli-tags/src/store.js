import fs from 'node:fs/promises'

export class TaskStore {
  constructor(file) {
    this.file = file
  }

  async list() {
    try {
      const value = JSON.parse(await fs.readFile(this.file, 'utf8'))
      return Array.isArray(value) ? value : []
    } catch {
      return []
    }
  }

  async save(tasks) {
    await fs.writeFile(this.file, `${JSON.stringify(tasks, null, 2)}\n`, 'utf8')
  }

  async add(text) {
    const tasks = await this.list()
    const task = { id: tasks.length + 1, text, done: false }
    tasks.push(task)
    await this.save(tasks)
    return task
  }
}