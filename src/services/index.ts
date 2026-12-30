import { appConfigSchema } from '../config/appConfig.ts'
import type { DataSource, Filter, Page } from '../types/waste.ts'
import { createHttpSource, SourceError, failureText } from './httpClient.ts'

export { SourceError, failureText }
export { ADAPTER_REGISTRY, decodeEnvelopeToSnapshot } from './adapters.ts'
export type { AdapterDescriptor, DataSourceFactory } from './adapters.ts'

/**
 * 创建统一数据源。
 * - `mode === 'http'`：仅加载 HTTP 客户端，不会导入或回退到 `src/mocks/`。
 * - `mode === 'mock'`：通过动态 `import()` 按需加载模拟账本，使其在 Vite 构建时拆分为独立 chunk。
 */
export function createSource(config: unknown): DataSource {
  const parsed = appConfigSchema.safeParse(config)
  if (!parsed.success) throw new SourceError('配置无效，请检查 config.js 或环境变量')
  const { mode, apiBase, timeoutMs, fieldRoutes } = parsed.data
  if (mode === 'http') {
    return createHttpSource({ apiBase, timeoutMs, fieldRoutes })
  }
  let mockPromise: Promise<DataSource> | undefined
  const loadMock = () => (mockPromise ??= import('../mocks/mockSource.ts').then(m => m.createMockSource()))
  return {
    mode: 'mock',
    async catalog(signal) {
      signal.throwIfAborted()
      const source = await loadMock()
      return source.catalog(signal)
    },
    async board<P extends Page>(page: P, filter: Filter, signal: AbortSignal) {
      signal.throwIfAborted()
      const source = await loadMock()
      return source.board(page, filter, signal)
    }
  }
}
