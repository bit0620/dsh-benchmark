const object = (properties, required = Object.keys(properties)) => ({
  type: 'object', properties, required, additionalProperties: false,
})
const array = items => ({ type: 'array', items })
const count = { type: 'integer' }
const text = { type: 'string' }
const flag = { type: 'boolean' }

export const outputs = {
  reading_import: object({ ok: flag, path: text, imported: count, skipped: count }),
  reading_stats: object({ ok: flag, all: count }),
  reading_feeds: object({ ok: flag, feeds: array(object({ id: text, title: text, count })) }),
}
