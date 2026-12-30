import { useState } from 'react'
import { groups } from '../types/waste.ts'
import type { Board, Matrix } from '../types/waste.ts'
import { Bridge } from '../charts/Bridge.tsx'
import { Donut } from '../charts/Donut.tsx'
import { LineBarChart } from '../charts/LineBarChart.tsx'
import type { ChartStyle } from '../charts/LineBarChart.tsx'
import { Panel } from '../components/Panel.tsx'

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

export function ScrapPage({ data: d }: { data: Board<'scrap'> }) {
  const [bridgeMode, setBridgeMode] = useState<'bar' | 'waterfall'>('bar')
  const max = Math.max(.01, ...groups.map(g => {
    const row = d[`waterfalls.${g}`]
    return Math.max(row?.totalPct ?? 0, row?.steps.reduce((s, v) => s + (v.sharePct ?? 0), 0) ?? 0)
  }))
  return <div className="scrap-grid">
    <Panel name="shiftShares" title="三个班（甲、乙、丙）浪费占比" extra={<span className="minor">随筛选联动</span>}>
      <Donut data={d.shiftShares} variant="shift" />
    </Panel>
    <MatrixPanel name="shiftWasteTrend" data={d.shiftWasteTrend} title="班次浪费趋势" kind="series" className="shift-trend" />
    <MatrixPanel name="paeTrend" data={d.paeTrend} title="PAE% 趋势" kind="pae" />
    <MatrixPanel name="overweightTrend" data={d.overweightTrend} title="超重% 趋势" kind="overweight" />
    <section className={'surface waterfalls ' + (bridgeMode === 'bar' ? 'flat-mode' : '')}>
      <div className="waterfalls-head">
        <h2>各工段浪费</h2>
        <span className="bridge-tip">{bridgeMode === 'bar' ? '均自 0% 基线起算，柱高按真实占比等比缩放' : '累计瀑布：柱高为本项增量，顶部为叠加位置'}</span>
        <div className="twin-modes bridge-modes" role="group" aria-label="工段图视图模式">
          <button type="button" aria-pressed={bridgeMode === 'bar'} onClick={() => setBridgeMode('bar')}>对比柱图</button>
          <button type="button" aria-pressed={bridgeMode === 'waterfall'} onClick={() => setBridgeMode('waterfall')}>累加瀑布</button>
        </div>
      </div>
      <div className="bridges">
        {groups.map(g => <Bridge key={g} group={g} limit={max} data={d[`waterfalls.${g}`]} mode={bridgeMode} />)}
      </div>
    </section>
  </div>
}
