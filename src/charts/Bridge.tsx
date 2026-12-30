import { shifts } from '../types/waste.ts'
import type { Group, Waterfall } from '../types/waste.ts'
import { cssVars, pct, shiftColors } from '../utils/format.ts'
import { useBoard } from '../components/BoardContext.tsx'
import { Empty, Issue } from '../components/Panel.tsx'
import { parts } from './geometry.ts'

export function Bridge({ data, group, limit, mode = 'bar' }: { data: Waterfall | null; group: Group; limit: number; mode?: 'bar' | 'waterfall' }) {
  const { issues } = useBoard()
  const name = 'waterfalls.' + group
  const color = group === 'ALL' ? '#3b8bff' : group === '丙班' ? '#f4bd41' : shiftColors[shifts.indexOf(group)]
  const bars = data ? [...data.steps, { id: '__total', label: 'Scrap', sharePct: data.totalPct }] : []
  const complete = data?.steps.every(step => step.sharePct != null)
  const stacked = mode === 'waterfall'
  let cumulative = 0
  return <section className="bridge" data-field={name} style={cssVars({ '--team': color })} aria-label={group + '各工段浪费'}>
    <h3>{group}</h3>
    {issues[name] ? <Issue name={name} /> : !data || !bars.length ? <Empty /> :
      <div className="bridge-scroll">
        <div className="bridge-plot" style={{ minWidth: bars.length > 6 ? bars.length * 59 : undefined }}>
          {bars.map((row, i) => {
            const total = i === bars.length - 1, value = row.sharePct
            const base = total || !stacked || !complete ? 0 : cumulative
            cumulative += value ?? 0
            const height = value !== null && (total || !stacked || complete) ? value / limit * 100 : 0
            const text = total || !stacked ? pct(value) : value === null ? '—' : '+' + pct(value)
            return <div className={'bridge-col' + (total ? ' total' : '')} key={i} title={row.label + ' ' + pct(value) + (stacked && !total ? '（累计 ' + pct(cumulative) + '）' : '')}>
              <div className="bridge-step" style={{ bottom: base / limit * 100 + '%', height: height + '%' }}>
                {height > 0 && <i />}<strong>{text}</strong>
              </div>
              <div className="bridge-label">{parts(row.label).map((part, k) => <span key={k}>{part}</span>)}</div>
            </div>
          })}
        </div>
      </div>}
  </section>
}
