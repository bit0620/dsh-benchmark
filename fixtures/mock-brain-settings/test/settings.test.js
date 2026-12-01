import test from 'node:test'
import assert from 'node:assert/strict'

import { buildSettings } from '../src/settings.js'

const catalog = {
  regions: {
    USA: { universes: ['TOP3000', 'TOP1000'], delays: [0, 1] },
    EUR: { universes: ['TOP2500'], delays: [1] },
  },
  datasets: [
    { id: 'fundamental6', regions: ['USA'], delays: [1], fields: ['liabilities', 'assets', 'cash'] },
    { id: 'analyst4', regions: ['USA', 'EUR'], delays: [0, 1], fields: ['sales', 'eps'] },
  ],
}

test('returns canonical settings with sorted fields and explicit values', () => {
  const settings = buildSettings(
    {
      datasetId: 'fundamental6',
      region: 'USA',
      universe: 'TOP3000',
      delay: 1,
      neutralization: 'SUBINDUSTRY',
      decay: 8,
      truncation: 0.05,
    },
    catalog,
  )

  assert.deepEqual(settings, {
    datasetId: 'fundamental6',
    region: 'USA',
    universe: 'TOP3000',
    delay: 1,
    neutralization: 'SUBINDUSTRY',
    decay: 8,
    truncation: 0.05,
    fields: ['assets', 'cash', 'liabilities'],
  })
})

test('applies USA defaults for neutralization, decay and truncation', () => {
  const settings = buildSettings(
    { datasetId: 'fundamental6', region: 'USA', universe: 'TOP1000', delay: 1 },
    catalog,
  )

  assert.equal(settings.neutralization, 'INDUSTRY')
  assert.equal(settings.decay, 4)
  assert.equal(settings.truncation, 0.08)
})

test('applies the non-USA neutralization default', () => {
  const settings = buildSettings(
    { datasetId: 'analyst4', region: 'EUR', universe: 'TOP2500', delay: 1 },
    catalog,
  )

  assert.equal(settings.neutralization, 'SUBINDUSTRY')
  assert.deepEqual(settings.fields, ['eps', 'sales'])
})

test('rejects an unknown region', () => {
  assert.throws(
    () => buildSettings({ datasetId: 'analyst4', region: 'ASI', universe: 'TOP2500', delay: 1 }, catalog),
    /unknown region/,
  )
})

test('rejects an unknown dataset', () => {
  assert.throws(
    () => buildSettings({ datasetId: 'price1', region: 'USA', universe: 'TOP3000', delay: 1 }, catalog),
    /unknown dataset/,
  )
})

test('rejects a dataset that is not available in the region', () => {
  assert.throws(
    () => buildSettings({ datasetId: 'fundamental6', region: 'EUR', universe: 'TOP2500', delay: 1 }, catalog),
    /not available in region/,
  )
})

test('rejects an unsupported universe', () => {
  assert.throws(
    () => buildSettings({ datasetId: 'analyst4', region: 'USA', universe: 'TOP500', delay: 0 }, catalog),
    /unsupported universe/,
  )
})

test('rejects a delay the dataset does not support', () => {
  assert.throws(
    () => buildSettings({ datasetId: 'fundamental6', region: 'USA', universe: 'TOP3000', delay: 0 }, catalog),
    /unsupported delay/,
  )
})

test('rejects an invalid neutralization', () => {
  assert.throws(
    () => buildSettings(
      { datasetId: 'analyst4', region: 'USA', universe: 'TOP3000', delay: 0, neutralization: 'MARKET' },
      catalog,
    ),
    /invalid neutralization/,
  )
})

test('rejects an invalid decay', () => {
  assert.throws(
    () => buildSettings({ datasetId: 'analyst4', region: 'USA', universe: 'TOP3000', delay: 0, decay: -1 }, catalog),
    /invalid decay/,
  )
})

test('rejects an invalid truncation', () => {
  assert.throws(
    () => buildSettings({ datasetId: 'analyst4', region: 'USA', universe: 'TOP3000', delay: 0, truncation: 0.75 }, catalog),
    /invalid truncation/,
  )
})

test('does not mutate the request or the catalog', () => {
  const request = { datasetId: 'analyst4', region: 'USA', universe: 'TOP3000', delay: 0, decay: 2 }
  const requestSnapshot = structuredClone(request)
  const catalogSnapshot = structuredClone(catalog)

  const settings = buildSettings(request, catalog)
  settings.fields.push('mutated')

  assert.deepEqual(request, requestSnapshot)
  assert.deepEqual(catalog, catalogSnapshot)
})
