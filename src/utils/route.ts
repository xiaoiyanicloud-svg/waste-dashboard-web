import { lines, pages, shifts } from '../types/waste.ts'
import type { Filter, Page, Route } from '../types/waste.ts'

export type { Route }
export const defaults: Filter = { line: 'PCS0', period: '', shift: '', inspection: '' }

export function dayCount(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function validPeriod(value: string) {
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  return y >= 1900 && y <= 9999 && (m === undefined || (m >= 1 && m <= 12 &&
    (d === undefined || (d >= 1 && d <= dayCount(y, m)))))
}

export function periodLabel(period: string) {
  return period ? period.split('-').map((part, i) => Number(part) + ['年', '月', '日'][i]).join('') : '年 / 月 / 日筛选'
}

export function parseRoute(hash: string): Route {
  const [token, query] = hash.replace(/^#\/?/, '').split('?')
  const page = pages.find(x => x === token) ?? 'solid'
  if (page === 'solid') return { page, filter: { ...defaults } }
  const params = new URLSearchParams(query)
  const period = params.get('period') ?? ''
  const inspection = params.get('inspection') ?? ''
  return {
    page,
    filter: {
      line: lines.find(l => l === params.get('line')) ?? defaults.line,
      period: validPeriod(period) ? period : '',
      shift: shifts.find(sh => sh === params.get('shift')) ?? '',
      inspection: page === 'line' && /^[^\u0000-\u001f\u007f<>]{1,100}$/u.test(inspection) ? inspection : ''
    }
  }
}

export function queryFor(page: Page, filter: Filter) {
  const params = new URLSearchParams()
  if (page === 'solid') return params
  params.set('line', filter.line)
  if (filter.period) params.set('period', filter.period)
  if (filter.shift) params.set('shift', filter.shift)
  if (page === 'line' && filter.inspection) params.set('inspection', filter.inspection)
  return params
}

export function routeFor(page: Page, filter: Filter) {
  const query = queryFor(page, filter).toString()
  return '#/' + page + (query ? '?' + query : '')
}
