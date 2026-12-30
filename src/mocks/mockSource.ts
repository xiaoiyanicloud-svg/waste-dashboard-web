import { catalogSchema, decode } from '../services/contract.ts'
import type { DataSource } from '../types/waste.ts'
import { sampleBoard, sampleCatalog } from './sampleData.ts'

export function createMockSource(): DataSource {
  return {
    mode: 'mock',
    async catalog(signal) {
      signal.throwIfAborted()
      return catalogSchema.parse(sampleCatalog)
    },
    async board(page, filter, signal) {
      signal.throwIfAborted()
      return decode(page, sampleBoard(page, filter))
    }
  }
}
