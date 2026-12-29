#!/usr/bin/env node
import { loadModels, resolveModels, runProcess } from '../src/runner.mjs'
import { inspectTargets } from '../src/profiles.mjs'

try {
  const models = await loadModels(resolveModels(process.argv[2]))
  const targets = await inspectTargets(models, process.env, runProcess)
  const seen = new Set()
  for (const { name, provider, model } of targets) {
    const key = provider + '/' + model
    console.log(name + ' -> ' + key)
    if (seen.has(key)) {
      console.error('duplicate configured model: ' + key)
      process.exitCode = 1
    }
    seen.add(key)
  }
} catch (error) {
  console.error('check-models: ' + error.message)
  process.exitCode = 2
}
