const object = (properties, required = Object.keys(properties)) => ({
  type: 'object', properties, required, additionalProperties: false,
})
const array = items => ({ type: 'array', items })
const count = { type: 'integer' }
const text = { type: 'string' }
const flag = { type: 'boolean' }

const series = array(object({ date: text, count }))
const feed = object({
  id: text, title: text, count, unread: count, addedAt: text,
}, ['id', 'title', 'count'])

export const outputs = {
  reading_import: object({
    ok: flag, path: text, imported: count, skipped: count,
    feedsImported: count, rulesImported: count,
  }),
  reading_stats: object({
    ok: flag, all: count, activity: series, readActivity: series,
  }),
  reading_feeds: object({ ok: flag, feeds: array(feed) }),
}
