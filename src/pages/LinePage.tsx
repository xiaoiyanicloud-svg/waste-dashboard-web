import type { Board, Matrix } from '../types/waste.ts'
import { Donut } from '../charts/Donut.tsx'
import { LineBarChart } from '../charts/LineBarChart.tsx'
import type { ChartStyle } from '../charts/LineBarChart.tsx'
import { ProcessBars } from '../charts/ProcessBars.tsx'
import { MetricCard } from '../components/MetricCard.tsx'
import { Panel } from '../components/Panel.tsx'
import { fmt } from '../utils/format.ts'

function MatrixPanel({ name, title, data, kind, className = '' }: {
  name: string; title: string; data: Matrix | null; kind: ChartStyle; className?: string
}) {
  const unit = data?.unit ?? ''
  const caption = unit === '%' && title.includes('%') ? '' : unit
  return <Panel name={name} title={title} extra={caption && <span className="unit">{caption}</span>}
    className={'chart-panel ' + kind + ' ' + className}>
    {data && <LineBarChart data={data} kind={kind} label={title} />}
  </Panel>
}

const ratios = [
  ['potatoStarchSharePct', '废土豆/淀粉总浪费占比'],
  ['beforeFryerSharePct', 'Before Fryer 废薯占比'],
  ['afterSsnSharePct', 'After SSN 废薯占比'],
  ['otherLossSharePct', 'Loss-Other 总浪费占比']
] as const

export function LinePage({ data: d }: { data: Board<'line'> }) {
  return <>
    <div className="kpis five">
      <MetricCard name="totalWaste" title="Total Waste" number={fmt(d.totalWaste?.value, 2)}
        unit={d.totalWaste?.unit ?? ''} primary definition={d.totalWaste?.definition} />
      {ratios.map(([name, title]) => <MetricCard key={name} name={name} title={title}
        number={fmt(d[name]?.value, 2)} unit="%" definition={d[name]?.definition} />)}
    </div>
    <div className="graph-grid">
      <Panel name="chipByInspection" title="废薯片 · 检测项分布">
        <Donut data={d.chipByInspection} variant="inspection" />
      </Panel>
      <Panel name="chipByProcess" title="各工序浪费分布（废薯片）" extra={<span className="unit">kg</span>}>
        {d.chipByProcess && <ProcessBars data={d.chipByProcess} />}
      </Panel>
      <MatrixPanel name="wasteTrends" data={d.wasteTrends} title="各项浪费趋势" kind="series" />
      <Panel name="otherLossBreakdown" title="浪费结构占比（Other loss）">
        <p className="chart-note">除废薯片之外的浪费</p>
        <Donut data={d.otherLossBreakdown} variant="loss" />
      </Panel>
      <Panel name="chipVsOtherSolid" title="废薯片 vs 其他固废">
        <Donut data={d.chipVsOtherSolid} variant="vs" />
      </Panel>
      <MatrixPanel name="chipLast30Days" data={d.chipLast30Days} title="废薯片近 30 天趋势" kind="daily" />
    </div>
  </>
}
