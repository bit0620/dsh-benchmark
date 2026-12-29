export function reconcile(limit, events) {
  let held = 0
  let spent = 0
  for (const event of events) {
    if (event.type === 'reserve') held += event.tokens
    if (event.type === 'settle') {
      held -= event.tokens
      spent += event.tokens
    }
  }
  return { available: limit - held - spent, spent, held, rejected: [] }
}
