export class Batcher {
  constructor(batchSize = null) {
    if (batchSize !== null && !Number.isSafeInteger(batchSize)) {
      throw new RangeError('batchSize must be a positive safe integer')
    }
    this.batchSize = batchSize
  }

  split(rows) {
    if (rows.length === 0) return []
    if (this.batchSize === null) return [rows.slice()]
    if (this.batchSize <= 0) return []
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
    if (!Number.isSafeInteger(batchSize)) {
      throw new RangeError('batchSize must be a positive safe integer')
    }
    if (!Number.isSafeInteger(bufferSize) || bufferSize < 0) {
      throw new RangeError('invalid bufferSize')
    }
    this.batchSize = batchSize
    this.bufferSize = Math.max(bufferSize, batchSize)
  }
}
