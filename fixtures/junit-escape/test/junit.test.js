import test from 'node:test'
import assert from 'node:assert/strict'

import { renderJUnit } from '../src/junit.js'

test('renders the exact document for passing and failing cases', () => {
  const xml = renderJUnit({
    name: 'suite',
    cases: [
      { name: 'pass & ok', ok: true },
      { name: 'fail', ok: false, message: 'bad <value>', detail: 'expected & got "x"' },
    ],
  })

  assert.equal(xml, [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<testsuite name="suite" tests="2" failures="1">',
    '  <testcase name="pass &amp; ok" classname="suite"/>',
    '  <testcase name="fail" classname="suite">',
    '    <failure message="bad &lt;value&gt;">expected &amp; got &quot;x&quot;</failure>',
    '  </testcase>',
    '</testsuite>',
    '',
  ].join('\n'))
})

test('escapes all five XML characters in attributes and text', () => {
  const xml = renderJUnit({
    name: 'a&b<c>d"e\'f',
    cases: [{ name: 'a&b<c>d"e\'f', ok: false, message: '<&>"\'', detail: '<&>"\'' }],
  })

  assert.match(xml, /<testsuite name="a&amp;b&lt;c&gt;d&quot;e&apos;f"/)
  assert.match(xml, /<testcase name="a&amp;b&lt;c&gt;d&quot;e&apos;f"/)
  assert.match(xml, /<failure message="&lt;&amp;&gt;&quot;&apos;">&lt;&amp;&gt;&quot;&apos;<\/failure>/)
})

test('replaces invalid control characters with U+FFFD', () => {
  const xml = renderJUnit({
    name: 'bad\u0000name\u001Bx',
    cases: [{ name: 'case\u0007\u000B', ok: true }],
  })

  assert.match(xml, /name="bad�name�x"/)
  assert.match(xml, /name="case��"/)
})

test('defaults a failing case to a failed message and empty detail', () => {
  const xml = renderJUnit({ name: 's', cases: [{ name: 'c', ok: false }] })

  assert.match(xml, /<failure message="failed"><\/failure>/)
})

test('handles an empty report', () => {
  assert.equal(renderJUnit({ name: 'empty', cases: [] }), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<testsuite name="empty" tests="0" failures="0">',
    '</testsuite>',
    '',
  ].join('\n'))
})

test('counts only failing cases in failures', () => {
  const xml = renderJUnit({
    name: 'counts',
    cases: [
      { name: 'a', ok: true },
      { name: 'b', ok: false },
      { name: 'c', ok: true },
      { name: 'd', ok: false },
    ],
  })

  assert.match(xml, /<testsuite name="counts" tests="4" failures="2">/)
})