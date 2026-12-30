import type { AdapterKind, DataSource, Envelope, Page } from '../types/waste.ts'
import { decode } from './contract.ts'

/**
 * 未来数据源接入预留协议（不擅自连接真实生产数据库或系统）。
 * 推荐架构：
 * - 工厂数据库（SQL Server / Oracle / PostgreSQL / MySQL）：由后端服务查询并统一通过 HTTP API（mode: "http"）输出；
 * - 生产系统（MES / ERP / SCADA）：由后端或 API 网关聚合认证后通过 HTTP API 或 `fieldRoutes` 分流提供；
 * - Excel 离线台账：可在后端导入入库后经 API 提供，或后续实现本接口的 `ExcelBatchAdapter` 解析后经 Zod `decode()` 校验渲染。
 */
export type AdapterDescriptor = {
  kind: AdapterKind
  label: string
  status: 'active' | 'reserved'
  description: string
}

export const ADAPTER_REGISTRY: readonly AdapterDescriptor[] = [
  {
    kind: 'mock',
    label: '模拟账本（离线演示）',
    status: 'active',
    description: '独立位于 src/mocks/，Vite 生产构建中以动态 chunk 隔离，http 模式下不会被浏览器请求。'
  },
  {
    kind: 'http',
    label: '标准 HTTP API 网关',
    status: 'active',
    description: '对接 OpenAPI 3.1 契约，支持字段级分流去重、快照批次一致性校验、401/403/3xx 识别与 traceId 透传。'
  },
  {
    kind: 'database',
    label: '工厂数据库（经后端 BFF）',
    status: 'reserved',
    description: '严禁浏览器直连数据库；后续由后端服务读取并返回符合 docs/openapi.json 的 JSON 快照。'
  },
  {
    kind: 'excel',
    label: 'Excel 台账导入适配',
    status: 'reserved',
    description: '预留解析器输出 Envelope 并通过 decodeEnvelopeToSnapshot() 校验，保持口径一致性。'
  },
  {
    kind: 'mes',
    label: 'MES / 生产系统集成',
    status: 'reserved',
    description: '可通过 config.js 的 fieldRoutes 按字段独立路由到产线/质量/环保等上游子系统网关。'
  }
] as const

export function decodeEnvelopeToSnapshot<P extends Page>(page: P, packet: Envelope) {
  return decode(page, packet)
}

export type DataSourceFactory = (signal: AbortSignal) => Promise<DataSource>
