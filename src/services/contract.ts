import * as z from 'zod'
import { groups, lines, pages, shifts } from '../types/waste.ts'
import type { Board, Page, Snapshot } from '../types/waste.ts'

// The deployed dashboard also works under a CSP without unsafe-eval.
z.config({ jitless: true })

export { pages, lines, shifts, groups }
export type { Page, Group, Filter, Catalog, Board, Snapshot, Envelope } from '../types/waste.ts'

const label = z.string().trim().min(1).max(100)
const amount = z.number().nonnegative().max(Number.MAX_SAFE_INTEGER)
const weight = amount.nullable()
const pct = z.number().min(0).max(100).nullable()
const measurement = z.object({ value: weight, unit: label, definition: label.optional() })
const share = z.object({ value: pct, definition: label.optional() })
const summary = z.object({ weightKg: weight, sharePct: pct })
const category = z.object({ id: label, label })
const unique = (rows: { id: string }[]) => new Set(rows.map(r => r.id)).size === rows.length
const optionList = z.array(category).max(500).refine(unique)

export const catalogSchema = z.object({
  years: z.array(z.number().int().min(1900).max(9999)).min(1).max(250)
    .refine(v => new Set(v).size === v.length),
  inspections: optionList
})

// Null points are gaps, not zero. Matrix rows share the same ordered set of labels.
export const matrixSchema = z.object({
  labels: z.array(label).max(500),
  unit: z.string().max(24),
  series: z.array(category.extend({ values: z.array(weight).max(500) })).max(60).refine(unique)
}).refine(d => d.series.every(row => row.values.length === d.labels.length), '坐标数量不匹配')

const daily = matrixSchema.refine(d => d.labels.length <= 30 && d.series.length <= 1 && d.unit === 'kg')
const trendPct = matrixSchema.refine(d => d.series.length <= 1 && d.unit === '%')

export const breakdownSchema = z.array(category.extend({ sharePct: pct })).max(150).refine(unique)
  .refine(rows => !rows.length || rows.some(r => r.sharePct === null) ||
    Math.abs(rows.reduce((t, r) => t + (r.sharePct ?? 0), 0) - 100) <= 0.5 ||
    rows.every(r => r.sharePct === 0), '占比合计异常')

export const stepsSchema = z.object({
  steps: z.array(category.extend({ sharePct: pct })).max(40).refine(unique),
  totalPct: pct
})

export const topSchema = z.object({
  productionPeriod: label,
  warehousePeriod: label,
  rows: z.array(category.extend({ productionT: weight, warehouseT: weight })).max(500).refine(unique)
})

export const rankingSchema = z.array(category.extend({
  weightKg: weight, treatment: z.enum(['paid', 'recovery']).nullable()
})).max(500).refine(unique)

export const processSchema = z.array(category.extend({ weightKg: weight })).max(150).refine(unique)

export const fields = {
  solid: {
    monthlyWeight: z.object({ weightKg: weight, momPct: z.number().nullable() }),
    categoryCount: z.number().int().nonnegative(),
    paidDisposal: summary,
    resaleRecovery: summary,
    disposalMtdByDept: matrixSchema,
    recoveryMtdByDept: matrixSchema,
    top3: topSchema,
    deptCategoryStacks: matrixSchema,
    categoryRanking: rankingSchema,
    wasteLast30Days: daily
  },
  line: {
    totalWaste: measurement,
    potatoStarchSharePct: share,
    beforeFryerSharePct: share,
    afterSsnSharePct: share,
    otherLossSharePct: share,
    chipByInspection: breakdownSchema,
    chipByProcess: processSchema,
    wasteTrends: matrixSchema,
    otherLossBreakdown: breakdownSchema,
    chipVsOtherSolid: breakdownSchema,
    chipLast30Days: daily
  },
  scrap: {
    shiftShares: breakdownSchema,
    shiftWasteTrend: matrixSchema,
    paeTrend: trendPct,
    overweightTrend: trendPct,
    'waterfalls.ALL': stepsSchema,
    'waterfalls.甲班': stepsSchema,
    'waterfalls.乙班': stepsSchema,
    'waterfalls.丙班': stepsSchema
  }
} as const

export const envelope = z.object({
  snapshotId: label,
  asOf: z.iso.datetime({ offset: true }),
  data: z.record(z.string(), z.unknown())
})

export const fieldNames = (page: Page) => Object.keys(fields[page])

export function pickValue(data: Record<string, unknown>, field: string): unknown {
  const [root, child] = field.split('.')
  if (!child) return data[root]
  const children = data[root]
  if (children === null) return null
  return children && typeof children === 'object' ? (children as Record<string, unknown>)[child] : undefined
}

export function setValue(data: Record<string, unknown>, key: string, value: unknown) {
  const [root, child] = key.split('.')
  if (!child) data[root] = value
  else {
    const children = (data[root] ??= {}) as Record<string, unknown>
    children[child] = value
  }
}

// Only a failed field becomes unavailable. Invalid numbers never reach chart geometry.
export function decode<P extends Page>(page: P, input: unknown,
  transportIssues: Record<string, string> = {}): Snapshot<P> {
  const packet = envelope.parse(input)
  const schemas: Record<string, z.ZodType> = fields[page]
  const values: Record<string, unknown> = {}
  const issues = { ...transportIssues }
  for (const [key, schema] of Object.entries(schemas)) {
    const value = pickValue(packet.data, key)
    if (issues[key] || value === null) {
      values[key] = null
      continue
    }
    const result = schema.safeParse(value)
    values[key] = result.success ? result.data : null
    if (!result.success) issues[key] = value === undefined ? '接口缺少字段' : '数据格式异常'
  }
  return { values: values as Board<P>, issues, snapshotId: packet.snapshotId, asOf: packet.asOf }
}
