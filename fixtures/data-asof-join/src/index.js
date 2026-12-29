export function lookup(requests, updates, maxAge) {
  return requests.map(req => {
    const update = updates.find(row => row.key === req.key && Math.abs(row.at - req.at) <= maxAge)
    return update?.value || null
  })
}
