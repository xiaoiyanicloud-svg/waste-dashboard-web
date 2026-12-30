import type { Ranking } from '../types/waste.ts'
import { fmt } from '../utils/format.ts'
import { Chevron, Empty } from '../components/Panel.tsx'

export function RankingBars({ data, link }: { data: Ranking; link: string }) {
  const max = Math.max(0, ...data.map(row => row.weightKg ?? 0))
  if (!data.length) return <Empty />
  return <ol className="rank-list" aria-label="各分类废料重量，单位千克">
    {data.map(row => {
      const chips = row.id === 'chips' || row.label === '废薯片'
      const width = max ? (row.weightKg ?? 0) / max * 100 : 0
      const type = row.treatment === 'paid' ? '付费处置' : row.treatment === 'recovery' ? '变卖回收' : '处置类型未提供'
      const content = <>
        <span className="rank-name">{row.label}{chips && <Chevron direction="right" />}</span>
        <span className="sr-only">{type}</span>
        <span className="bar-track"><i style={{ width: width + '%' }} className={row.treatment ?? 'unclassified'} /></span>
        <strong>{fmt(row.weightKg, 1)}</strong>
      </>
      const title = row.label + ' · ' + type + ' · ' + fmt(row.weightKg, 1) + ' kg'
      return <li key={row.id}>
        {chips ? <a className="rank-row" href={link} title={title + ' · 进入二级专题'}>{content}<span className="sr-only">进入二级专题</span></a>
          : <div className="rank-row" title={title}>{content}</div>}
      </li>
    })}
  </ol>
}
