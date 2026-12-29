export function reconcile(limit, events) {
  let held = 0
  let spent = 0
  const rejected = []
  const reservations = new Map()
  events.forEach(({ id, type, tokens }, index) => {
    const reserved = reservations.get(id)
    if (type === 'reserve') {
      if (reservations.has(id) || tokens > limit - held - spent) {
        rejected.push(index)
        return
      }
      reservations.set(id, tokens)
      held += tokens
    } else {
      if (reserved == null || (type === 'settle' && tokens > reserved)) {
        rejected.push(index)
        return
      }
      held -= reserved
      if (type === 'settle') spent += tokens
      reservations.set(id, null)
    }
  })
  return { available: limit - held - spent, spent, held, rejected }
}
