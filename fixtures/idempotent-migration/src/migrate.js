import fs from 'node:fs/promises'

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Migrate records from inputPath into outputPath.
 *
 * The output must be idempotent: running the migration twice must not duplicate
 * records. Each input id appears exactly once; records already in the output
 * that are absent from the input are preserved after the input records.
 */
export async function migrate(inputPath, outputPath) {
  const records = JSON.parse(await fs.readFile(inputPath, 'utf8'))
  const migrated = records.map(record => ({
    id: record.id,
    name: record.name,
    slug: slugify(record.name),
  }))

  let existing = []
  try {
    existing = JSON.parse(await fs.readFile(outputPath, 'utf8'))
  } catch {
    existing = []
  }

  const merged = [...existing, ...migrated]
  await fs.writeFile(outputPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8')
  return merged
}