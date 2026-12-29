export async function withLeases(names, acquire, work) {
  const leases = await Promise.all(names.map(name => acquire(name)))
  const result = await work(leases.map(lease => lease.value))
  for (const lease of leases) await lease.release()
  return result
}
