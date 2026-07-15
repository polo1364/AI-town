export interface SessionIdAllocator {
  next(prefix: string): string
  reserve(ids: Iterable<string>): void
}

export function createSessionIdAllocator(initialIds: Iterable<string>): SessionIdAllocator {
  const reserved = new Set(initialIds)
  const counters = new Map<string, number>()

  return {
    reserve(ids) {
      for (const id of ids) reserved.add(id)
    },
    next(prefix) {
      let candidateNumber = counters.get(prefix) ?? 0
      let candidate = ''
      do {
        candidateNumber += 1
        candidate = `${prefix}-${candidateNumber}`
      } while (reserved.has(candidate))
      counters.set(prefix, candidateNumber)
      reserved.add(candidate)
      return candidate
    },
  }
}
