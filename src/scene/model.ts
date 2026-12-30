import type { Board } from '../types/waste.ts'
import type { TwinModel } from './types.ts'

export function buildTwinModel(data: Board<'solid'>): TwinModel {
  const ranking = data.categoryRanking ?? []
  const hasTotal = data.monthlyWeight !== null || ranking.length > 0
  const total = data.monthlyWeight?.weightKg ?? ranking.reduce((s, r) => s + (r.weightKg ?? 0), 0)
  const paidKg = data.paidDisposal?.weightKg ?? 0
  const recKg = data.resaleRecovery?.weightKg ?? 0
  const paidShare = data.paidDisposal?.sharePct ?? (total > 0 ? paidKg / total * 100 : 0)
  const recShare = data.resaleRecovery?.sharePct ?? (total > 0 ? recKg / total * 100 : 0)
  const paidIds = new Set(ranking.filter(r => r.treatment === 'paid').map(r => r.id))
  const labels = data.deptCategoryStacks?.labels ?? []
  const series = data.deptCategoryStacks?.series ?? []
  const depts = labels.map((label, di) => {
    let paid = 0, rec = 0, topVal = -1, topCat = ''
    for (const s of series) {
      const val = s.values[di] ?? 0
      if (val > topVal) { topVal = val; topCat = s.label }
      if (paidIds.has(s.id)) paid += val
      else rec += val
    }
    const sum = paid + rec
    const recRate = sum > 0 ? rec / sum * 100 : 0
    return {
      id: 'dept-' + di, label, weightKg: sum, paidKg: paid, recoveryKg: rec,
      sharePct: total > 0 ? sum / total * 100 : 0, recRate, topCat
    }
  })
  const cats = ranking.map(r => {
    const wKg = r.weightKg ?? 0
    const isPaid = r.treatment === 'paid'
    const isChips = r.id === 'chips' || r.label === '废薯片'
    return {
      id: r.id, label: r.label, weightKg: wKg,
      kind: (isPaid ? 'paid' : 'recovery') as 'paid' | 'recovery',
      sharePct: total > 0 ? wKg / total * 100 : 0,
      link: isChips
    }
  })
  const chips = cats.find(c => c.link)
  const chipsPaidShare = chips && paidKg > 0 ? (chips.weightKg / paidKg) * 100 : 0
  const dailyValues = (data.wasteLast30Days?.series[0]?.values ?? []).map(v => v ?? 0)
  const validDaily = (data.wasteLast30Days?.series[0]?.values ?? []).filter((v): v is number => v !== null)
  const last7 = validDaily.slice(-7)
  const avg7d = last7.length > 0 ? last7.reduce((a, b) => a + b, 0) / last7.length : 0
  return { hasTotal, total, paidKg, recKg, paidShare, recShare, depts, cats, chips, chipsPaidShare, dailyValues, avg7d }
}
