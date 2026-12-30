import type { Top } from '../types/waste.ts'
import { fmt } from '../utils/format.ts'
import { Empty } from './Panel.tsx'

export function TopTable({ data }: { data: Top }) {
  if (!data.rows.length) return <Empty />
  return <div className="ledger"><table aria-label="生产与仓库 TOP3 数据">
    <thead><tr><th scope="col">废料分类</th>
      <th scope="col">生产数据（t）<span>{data.productionPeriod}</span></th>
      <th scope="col">仓库数据（t）<span>{data.warehousePeriod}</span></th>
    </tr></thead>
    <tbody>{data.rows.map(r => <tr key={r.id}><th scope="row">{r.label}</th>
      {[r.productionT, r.warehouseT].map((v, i) => <td key={i} className={v === null ? 'missing' : ''}>{fmt(v, 2)}</td>)}
    </tr>)}</tbody>
  </table></div>
}
