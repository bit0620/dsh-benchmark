export function findLeaks(rows) {
  const train = rows.filter(row => row.split === 'train')
  return rows.filter(row => row.split === 'eval')
    .flatMap(row => train.filter(x => x.source === row.source || x.fingerprint === row.fingerprint)
      .map(x => [x.id, row.id]))
}
