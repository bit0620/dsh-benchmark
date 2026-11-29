#!/usr/bin/env node
/**
 * Check relative Markdown links in this repository's docs.
 *
 * Skips external URLs, anchors, and anything under node_modules/results.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const skipDirs = new Set(['node_modules', '.git', 'results', '.tmp-validate'])

const files = await collectMarkdown(root)
const broken = []

for (const file of files) {
  const text = await fs.readFile(file, 'utf8')
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const target = match[1]
    if (/^(?:https?:|mailto:|#)/.test(target)) continue
    const [pathPart] = target.split('#')
    if (pathPart === '') continue
    const resolved = path.resolve(path.dirname(file), pathPart)
    if (!resolved.startsWith(root + path.sep) && resolved !== root) {
      broken.push(`${relative(file)}: outside the repo: ${target}`)
      continue
    }
    try {
      await fs.access(resolved)
    } catch {
      broken.push(`${relative(file)}: missing ${target}`)
    }
  }
}

if (broken.length > 0) {
  for (const line of broken) process.stderr.write(`error: ${line}\n`)
  process.exitCode = 1
} else {
  process.stdout.write(`ok ${files.length} markdown files, all relative links resolve\n`)
}

async function collectMarkdown(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const found = []
  for (const entry of entries) {
    if (skipDirs.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...await collectMarkdown(full))
    else if (entry.isFile() && entry.name.endsWith('.md')) found.push(full)
  }
  return found
}

function relative(file) {
  return path.relative(root, file)
}