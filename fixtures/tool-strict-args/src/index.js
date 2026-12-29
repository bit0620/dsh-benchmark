export function reminder(input) {
  return {
    title: String(input.title).trim(),
    delay: Number(input.delay) || 10,
    delivery: {
      channel: input.delivery?.channel ?? 'chat',
      silent: input.delivery?.silent || true,
    },
  }
}
