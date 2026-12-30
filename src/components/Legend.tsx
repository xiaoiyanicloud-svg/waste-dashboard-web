import { useEffect, useId, useState } from 'react'
import { colorFor } from '../utils/format.ts'
import { Chevron, Mark } from './Panel.tsx'

type LegendItem = { label: string; id: string }

export function Legend({ items, colors, limit = 7 }: { items: LegendItem[]; colors?: string[] | undefined; limit?: number }) {
  const [index, change] = useState(0)
  const count = Math.ceil(items.length / limit)
  const page = Math.max(0, Math.min(index, count - 1))
  const offset = page * limit
  const heading = useId()
  useEffect(() => change(0), [items])
  const content = items.slice(offset, offset + limit)
  return <div id={heading} className={'legend ' + (items.length > 3 ? 'paged' : '')}>
    {content.map((s, i) => <span key={s.id} title={s.label}>
      <Mark color={colorFor(s.label, i + offset, colors)} /><span>{s.label}</span>
    </span>)}
    {count > 1 && <div className="pager">
      <button type="button" aria-controls={heading} disabled={page === 0} aria-label="上一页图例" onClick={() => change(page - 1)}>
        <Chevron direction="left" /></button>
      <span aria-live="polite">{page + 1} / {count}</span>
      <button type="button" aria-controls={heading} disabled={page === count - 1} aria-label="下一页图例" onClick={() => change(page + 1)}>
        <Chevron direction="right" /></button>
    </div>}
  </div>
}
