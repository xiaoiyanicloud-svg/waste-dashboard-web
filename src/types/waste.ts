import type { z } from 'zod'
import type { catalogSchema, fields, matrixSchema, breakdownSchema, stepsSchema, rankingSchema, processSchema, topSchema, envelope } from '../services/contract.ts'

export const pages = ['solid', 'line', 'scrap'] as const
export const lines = ['STAX-1', 'PCS0'] as const
export const shifts = ['甲班', '乙班', '丙班'] as const
export const groups = ['ALL', ...shifts] as const

export type Page = typeof pages[number]
export type LineId = typeof lines[number]
export type ShiftId = typeof shifts[number]
export type Group = typeof groups[number]

export type Filter = {
  line: LineId
  period: string
  shift: '' | ShiftId
  inspection: string
}

export type Route = {
  page: Page
  filter: Filter
}

export type Catalog = z.infer<typeof catalogSchema>
export type Matrix = z.infer<typeof matrixSchema>
export type Breakdown = z.infer<typeof breakdownSchema>
export type Waterfall = z.infer<typeof stepsSchema>
export type Ranking = z.infer<typeof rankingSchema>
export type Process = z.infer<typeof processSchema>
export type Top = z.infer<typeof topSchema>
export type Envelope = z.infer<typeof envelope>

export type Board<P extends Page> = {
  [K in keyof typeof fields[P]]: z.infer<typeof fields[P][K]> | null
}

export type Snapshot<P extends Page> = {
  values: Board<P>
  issues: Record<string, string>
  snapshotId: string
  asOf: string
}

export type DataMode = 'mock' | 'http'

export type AppConfig = {
  mode: DataMode
  apiBase: string
  timeoutMs: number
  fieldRoutes: Record<string, string>
}

export type DataSource = {
  mode: DataMode
  catalog: (signal: AbortSignal) => Promise<Catalog>
  board: <P extends Page>(page: P, filter: Filter, signal: AbortSignal) => Promise<Snapshot<P>>
}

/**
 * 预留扩展源类型：
 * - mock：内置闭合模拟账本（独立懒加载 chunk）
 * - http：工厂后端 REST / BFF 网关（数据库与 MES/生产系统推荐通过此接口统一接入）
 * - excel / database / mes：后续可基于相同 Snapshot<P> 与 Zod decode() 契约接入
 */
export type AdapterKind = DataMode | 'excel' | 'database' | 'mes'
