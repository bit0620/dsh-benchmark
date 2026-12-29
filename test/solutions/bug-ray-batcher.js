function validateSize(value) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError('batchSize must be a positive safe integer')
  }
}

export class Batcher {
  constructor(batchSize = null) {
    if (batchSize !== null) validateSize(batchSize)
    this.batchSize = batchSize
  }

  split(rows) {
    if (rows.length === 0) return []
    if (this.batchSize === null) return [rows.slice()]
    const chunks = []
    for (let i = 0; i < rows.length; i += this.batchSize) {
      chunks.push(rows.slice(i, i + this.batchSize))
    }
    return chunks
  }
}

// Scheduler settings for a local shuffle. The worker consumes this plan.
export class ShufflingBatcher {
  constructor(batchSize, bufferSize) {
    if (batchSize == null) throw new TypeError('shuffle needs batchSize')
    validateSize(batchSize)
    if (!Number.isSafeInteger(bufferSize) || bufferSize < 0) {
      throw new RangeError('invalid bufferSize')
    }
    this.batchSize = batchSize
    this.bufferSize = Math.max(bufferSize, batchSize)
  }
}
