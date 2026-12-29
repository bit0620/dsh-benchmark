export function reminder(input) {
  function checkFields(value, keys, path) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(path || 'input')
    }
    for (const key of Object.keys(value)) {
      if (!keys.includes(key)) throw new Error(path ? path + '.' + key : key)
    }
  }
  checkFields(input, ['title', 'delay', 'delivery'], '')
  const { title, delay = 10, delivery = {} } = input
  if (typeof title !== 'string' || !title.trim()) throw new Error('title')
  if (!Number.isInteger(delay) || delay < 0 || delay > 1440) throw new Error('delay')
  checkFields(delivery, ['channel', 'silent'], 'delivery')
  const { channel = 'chat', silent = true } = delivery
  if (!['chat', 'email'].includes(channel)) throw new Error('delivery.channel')
  if (typeof silent !== 'boolean') throw new Error('delivery.silent')
  return { title: title.trim(), delay, delivery: { channel, silent } }
}
