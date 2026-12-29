export async function withLeases(names, acquire, work) {
  const leases = []
  const errors = []
  let result
  try {
    for (const name of names) leases.push(await acquire(name))
    result = await work(leases.map(lease => lease.value))
  } catch (error) {
    errors.push(error)
  }
  for (const lease of leases.reverse()) {
    try {
      await lease.release()
    } catch (error) {
      errors.push(error)
    }
  }
  if (errors.length === 1) throw errors[0]
  if (errors.length > 1) throw new AggregateError(errors)
  return result
}
