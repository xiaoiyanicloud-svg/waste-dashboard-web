import type { Process } from '../types/waste.ts'
import { compact } from '../utils/format.ts'
import { Empty } from '../components/Panel.tsx'

export function ProcessBars({ data }: { data: Process }) {
  if (!data.length) return <Empty />
  const highest = Math.max(...data.map(r => r.weightKg ?? 0), 1)
  const power = 10 ** Math.floor(Math.log10(highest))
  const max = Math.ceil(highest / power * 2) / 2 * power
  return <div className="process">
    <p className="chart-note">按车间 / 工序环节统计总重量</p>
    <div className="process-rows">
      {data.map(r => <div key={r.id} className="process-row">
        <span>{r.label}</span>
        <span className="bar-track"><i style={{ width: (r.weightKg ?? 0) / max * 100 + '%', minWidth: r.weightKg ? 1 : 0 }} /></span>
        <strong>{compact(r.weightKg)}</strong>
      </div>)}
    </div>
    <div className="process-axis" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => <span key={i} style={{ left: (i * 20) + '%' }}>{compact(i / 5 * max)}</span>)}
    </div>
  </div>
}
