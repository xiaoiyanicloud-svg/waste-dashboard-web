import type { Board, Matrix } from '../types/waste.ts'
import { LineBarChart } from '../charts/LineBarChart.tsx'
import type { ChartStyle } from '../charts/LineBarChart.tsx'
import { RankingBars } from '../charts/RankingBars.tsx'
import { MetricCard, ShareBar } from '../components/MetricCard.tsx'
import { Mark, Panel } from '../components/Panel.tsx'
import { TopTable } from '../components/TopTable.tsx'
import { TwinCore } from '../scene/TwinCore.tsx'
import { fmt, pct } from '../utils/format.ts'

function MatrixPanel({ name, title, data, kind, colors, className = '' }: {
  name: string; title: string; data: Matrix | null; kind: ChartStyle; colors?: string[]; className?: string
}) {
  const mtd = name.endsWith('MtdByDept')
  const unit = data?.unit ?? ''
  const caption = [mtd ? 'MTD' : '', unit === '%' && title.includes('%') ? '' : unit].filter(Boolean).join(' · ')
  return <Panel name={name} title={title} extra={caption && <span className="unit">{caption}</span>}
    className={'chart-panel ' + kind + ' ' + className}>
    {data && <LineBarChart data={data} kind={kind} label={title} colors={colors} />}
  </Panel>
}

const paid = ['#d96528', '#f0963e', '#f5cb75']
const recovered = ['#0f9e79', '#2bd4a4', '#96efd5']
const departments = ['#2f8bff', '#20c9a6', '#7fa8d9', '#928bf5', '#38bdf8', '#f4bd41',
  '#eb8a3e', '#e06c88', '#68d3b8', '#5b85e0', '#a2be78', '#c28cc4']

export function SolidPage({ data: d, link }: { data: Board<'solid'>; link: string }) {
  const mom = d.monthlyWeight?.momPct
  return <>
    <div className="kpis four">
      <MetricCard name="monthlyWeight" title="本月废料总重量" number={fmt(d.monthlyWeight?.weightKg)} unit="kg" primary>
        <span>{mom == null ? '—' : (mom > 0 ? '↑ ' : mom < 0 ? '↓ ' : '') + pct(Math.abs(mom), 1)}</span>环比上月
      </MetricCard>
      <MetricCard name="categoryCount" title="废料分类数" number={fmt(d.categoryCount, 0)} unit="类">覆盖全部在用分类</MetricCard>
      <MetricCard name="paidDisposal" title="付费环保处置" number={fmt(d.paidDisposal?.weightKg)} unit="kg">
        <ShareBar value={d.paidDisposal?.sharePct ?? null} color="var(--orange)" />
      </MetricCard>
      <MetricCard name="resaleRecovery" title="变卖回收（浪费品）" number={fmt(d.resaleRecovery?.weightKg)} unit="kg">
        <ShareBar value={d.resaleRecovery?.sharePct ?? null} color="var(--green)" />
      </MetricCard>
    </div>
    <div className="solid-grid">
      <MatrixPanel name="disposalMtdByDept" data={d.disposalMtdByDept} title="环保处置对比" kind="stack" colors={paid} className="solid-disposal" />
      <TwinCore data={d} link={link} />
      <Panel name="top3" title="TOP3 数据" className="solid-top3">{d.top3 && <TopTable data={d.top3} />}</Panel>
      <MatrixPanel name="recoveryMtdByDept" data={d.recoveryMtdByDept} title="回收处置对比" kind="stack" colors={recovered} className="solid-recovery" />
      <MatrixPanel name="deptCategoryStacks" data={d.deptCategoryStacks} title="部门 × 分类废料分布（堆叠）" kind="stack" colors={departments} className="solid-stacks" />
      <Panel name="categoryRanking" title="各分类废料重量排行" className="rank-panel solid-rank"
        extra={<div className="rank-key"><span><Mark color="var(--orange)" />付费处置</span>
          <span><Mark color="var(--green)" />变卖回收</span><span className="unit">kg</span></div>}>
        {d.categoryRanking && <RankingBars data={d.categoryRanking} link={link} />}
      </Panel>
      <MatrixPanel name="wasteLast30Days" data={d.wasteLast30Days} title="近 30 天废料重量趋势" kind="daily" className="solid-daily" />
    </div>
  </>
}
