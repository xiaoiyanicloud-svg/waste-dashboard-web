import { catalogSchema, decode, envelope, fieldNames, pickValue, setValue } from './contract.ts'
import type { AppConfig, DataSource, Envelope, Filter, Page } from '../types/waste.ts'
import { queryFor } from '../utils/route.ts'

export class SourceError extends Error {}
export const failureText = (e: unknown) => e instanceof SourceError ? e.message : '数据暂不可用，请稍后重试'

async function get(path: string, query: URLSearchParams, signal: AbortSignal, timeoutMs: number) {
  const url = new URL(path, location.href)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new SourceError('请通过 HTTP 服务访问并检查接口配置')
  }
  url.search = query.toString()
  const request = new AbortController()
  const cancel = () => request.abort()
  signal.throwIfAborted()
  signal.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(cancel, timeoutMs)
  try {
    const response = await fetch(url, {
      signal: request.signal, cache: 'no-store', credentials: 'same-origin',
      headers: { Accept: 'application/json' }, redirect: 'manual'
    })
    if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
      throw new SourceError('会话已过期或接口发生跳转，请刷新重新登录')
    }
    if (!response.ok) {
      const rawId = ['x-request-id', 'x-trace-id', 'x-correlation-id']
        .map(name => response.headers.get(name)).find(Boolean)
      const trace = rawId?.replace(/[^\w.:-]/g, '').slice(0, 48)
      const suffix = trace ? '（编号：' + trace + '）' : ''
      if (response.status === 401) throw new SourceError('登录已过期或未登录，请重新登录后重试' + suffix)
      if (response.status === 403) throw new SourceError('无权访问该数据，请联系管理员' + suffix)
      throw new SourceError('接口请求失败（' + response.status + '）' + suffix)
    }
    const body: unknown = await response.json()
    return body
  } catch (e) {
    signal.throwIfAborted()
    if (request.signal.aborted) throw new SourceError('请求超时，请稍后重试')
    if (e instanceof SyntaxError) throw new SourceError('接口响应不是有效 JSON')
    if (e instanceof SourceError) throw e
    throw new SourceError('无法连接数据服务')
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

function readPacket(raw: unknown) {
  const result = envelope.safeParse(raw)
  if (!result.success) throw new SourceError('接口响应结构异常')
  return result.data
}

export function createHttpSource(config: Omit<AppConfig, 'mode'>): DataSource {
  const base = config.apiBase.replace(/\/$/, '')
  const { timeoutMs, fieldRoutes } = config
  return {
    mode: 'http',
    async catalog(signal) {
      const result = catalogSchema.safeParse(await get(base + '/options', new URLSearchParams(), signal, timeoutMs))
      if (!result.success) throw new SourceError('筛选选项格式异常')
      return result.data
    },
    async board<P extends Page>(page: P, filter: Filter, signal: AbortSignal) {
      const params = queryFor(page, filter)
      const paths = new Map<string, string[]>()
      // Multiple fields may share a gateway route. Fetch that route only once.
      for (const key of fieldNames(page)) {
        const url = fieldRoutes[page + '.' + key] ?? base + '/' + page
        const keys = paths.get(url) ?? []
        keys.push(key)
        paths.set(url, keys)
      }
      const results = await Promise.all([...paths].map(async ([url, keys]) => {
        try {
          return { keys, packet: readPacket(await get(url, params, signal, timeoutMs)), url }
        } catch (e) {
          signal.throwIfAborted()
          return { keys, error: failureText(e), url }
        }
      }))
      signal.throwIfAborted()
      const primary: Envelope | undefined = results.find(r => r.url === base + '/' + page)?.packet ??
        results.find(r => r.packet)?.packet
      if (!primary) throw new SourceError(results[0]?.error ?? '接口无可用数据')
      const issues: Record<string, string> = {}
      const data: Record<string, unknown> = {}
      for (const result of results) {
        const part = result.packet
        for (const key of result.keys) {
          if (!part) issues[key] = result.error ?? '模块不可用'
          else if (part.snapshotId !== primary.snapshotId || part.asOf !== primary.asOf) {
            issues[key] = '数据批次不一致'
          } else setValue(data, key, pickValue(part.data, key))
        }
      }
      return decode(page, { ...primary, data }, issues)
    }
  }
}
