export function decide(request, rules) {
  const rule = rules.find(item => item.project === request.project && item.action === request.action)
  return rule?.effect ?? 'ask'
}
