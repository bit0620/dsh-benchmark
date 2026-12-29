export function decide({ project, action, units }, rules) {
  let decision
  for (const rule of rules) {
    if (rule.project !== '*' && rule.project !== project) continue
    if (rule.action !== '*' && rule.action !== action) continue
    if (units < (rule.minUnits ?? 0)) continue
    if (rule.effect === 'deny') return 'deny'
    if (rule.effect === 'ask' || decision === undefined) decision = rule.effect
  }
  return decision ?? 'ask'
}
