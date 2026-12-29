export function summarizeStream(chunks) {
  const first = chunks[0] ?? {}
  const response = {
    id: first.id || null,
    model: first.model || null,
    created: first.created || null,
    system_fingerprint: first.system_fingerprint || null,
    text: '',
    totalTokens: null,
  }
  for (const chunk of chunks) {
    response.text += chunk.choices?.[0]?.delta?.content ?? ''
    if (chunk.usage?.total_tokens != null) response.totalTokens = chunk.usage.total_tokens
  }
  return response
}
