export function summarizeStream(chunks) {
  const response = {
    id: null, model: null, created: null, system_fingerprint: null,
    text: '', totalTokens: null,
  }
  for (const chunk of chunks) {
    for (const field of ['id', 'model', 'system_fingerprint']) {
      const value = chunk[field]
      if (response[field] === null && typeof value === 'string' && value.trim()) {
        response[field] = value
      }
    }
    if (response.created === null && Number.isSafeInteger(chunk.created) && chunk.created > 0) {
      response.created = chunk.created
    }
    response.text += chunk.choices?.[0]?.delta?.content ?? ''
    if (chunk.usage?.total_tokens != null) response.totalTokens = chunk.usage.total_tokens
  }
  return response
}
