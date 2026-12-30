import * as z from 'zod'
import { fieldNames, pages } from '../services/contract.ts'
import type { AppConfig } from '../types/waste.ts'

const allowedKeys = new Set(pages.flatMap(page => fieldNames(page).map(name => page + '.' + name)))
const pathSchema = z.string().trim().min(1).max(1024)
  .refine(v => /^(?:https?:\/\/[^/]+|\/(?!\/))/.test(v) && !/[?#\\\s]/.test(v) && !v.includes('..'))

export const appConfigSchema = z.object({
  mode: z.enum(['mock', 'http']),
  apiBase: pathSchema.default('/api/waste/v1'),
  timeoutMs: z.number().int().min(1000).max(90000).default(12000),
  fieldRoutes: z.record(z.string(), pathSchema).default({}).refine(obj =>
    Object.keys(obj).every(name => allowedKeys.has(name)))
}).strict()

export const defaultAppConfig: AppConfig = {
  mode: 'mock',
  apiBase: '/api/waste/v1',
  timeoutMs: 12000,
  fieldRoutes: {}
}

/**
 * 分层配置解析（高 -> 低）：
 * 1. 运行时 `window.WASTE_DASHBOARD_CONFIG`（来自部署目录 `config.js`，运维可原位调整无需重建）
 * 2. 构建期环境变量 `import.meta.env.VITE_*`
 * 3. 安全默认值（mock 模式，不主动连向任何生产地址）
 * 若显式提供了 `runtime` 配置但格式非法，则原样透传给 Zod 严格校验以报错，绝不静默降级为 mock。
 */
export function resolveAppConfig(
  runtime: unknown = typeof window !== 'undefined' ? window.WASTE_DASHBOARD_CONFIG : undefined,
  env: Record<string, string | undefined> = (import.meta as { env?: Record<string, string | undefined> }).env ?? {}
): unknown {
  if (runtime !== undefined) return runtime
  const rawMode = env.VITE_DATA_MODE?.trim()
  const rawBase = env.VITE_API_BASE?.trim()
  const rawTimeout = env.VITE_API_TIMEOUT_MS?.trim()
  const timeout = rawTimeout ? Number(rawTimeout) : undefined
  return {
    mode: rawMode || defaultAppConfig.mode,
    ...(rawBase ? { apiBase: rawBase } : {}),
    ...(timeout !== undefined ? { timeoutMs: timeout } : {})
  }
}
