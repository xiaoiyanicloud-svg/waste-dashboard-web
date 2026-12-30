import type { Page } from '../types/waste.ts'

export function Loading({ page }: { page: Page }) {
  return <div className="loading" role="status">
    <span className="sr-only">正在读取看板数据</span>
    {page !== 'scrap' && <div className={'kpis ' + (page === 'line' ? 'five' : 'four')}>
      {Array.from({ length: page === 'line' ? 5 : 4 }, (_, i) => <div key={i} className="surface" />)}
    </div>}
    <div className={page === 'scrap' ? 'scrap-grid' : 'graph-grid'}>
      {Array.from({ length: page === 'scrap' ? 5 : 6 }, (_, i) => <div key={i} className={'surface ' + (i === 4 && page === 'scrap' ? 'waterfalls' : '')} />)}
    </div>
  </div>
}
