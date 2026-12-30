import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { lines, shifts } from '../types/waste.ts'
import type { Catalog, Filter } from '../types/waste.ts'
import { dayCount, periodLabel } from '../utils/route.ts'
import { Chevron } from './Panel.tsx'

function Select({ value, label, onSelect, disabled = false, children }: {
  value: string; label: string; onSelect: (value: string) => void; disabled?: boolean; children: ReactNode
}) {
  return <label className="picker">
    <select value={value} aria-label={label} disabled={disabled} onChange={e => onSelect(e.target.value)}>{children}</select>
    <Chevron />
  </label>
}

function Period({ years, value, onSelect }: { years: number[]; value: string; onSelect: (v: string) => void }) {
  const [open, toggle] = useState(false)
  const [draft, setDraft] = useState(value)
  const [year = '', month = '', day = ''] = draft.split('-')
  const id = useId()
  const control = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = () => { toggle(false); trigger.current?.focus() }
  useEffect(() => {
    if (!open) return
    control.current?.querySelector('select')?.focus()
    const outside = (e: Event) => { if (!control.current?.contains(e.target as Node)) toggle(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  const options = (n: number, suffix: string) => Array.from({ length: n }, (_, i) =>
    <option key={i} value={String(i + 1).padStart(2, '0')}>{i + 1}{suffix}</option>)
  return <div className="period" ref={control} onKeyDown={e => {
    if (e.key === 'Escape' && open) { e.preventDefault(); close() }
  }}>
    <button className="date-trigger" type="button" ref={trigger} aria-controls={open ? id : undefined}
      aria-expanded={open} aria-haspopup="dialog" aria-label={'选择统计周期，' + periodLabel(value)}
      onClick={() => { setDraft(value); toggle(!open) }}>{periodLabel(value)}<Chevron /></button>
    {open && <div className="date-pop surface" id={id} role="dialog" aria-label="统计周期">
      <div className="date-selects">
        <Select value={year} label="年份" onSelect={setDraft}>
          <option value="">全部年份</option>{years.map(y => <option key={y} value={y}>{y}年</option>)}
        </Select>
        <Select value={month} label="月份" disabled={!year} onSelect={m => setDraft(m ? year + '-' + m : year)}>
          <option value="">全年</option>{options(12, '月')}
        </Select>
        <Select value={day} label="日期" disabled={!month} onSelect={d => setDraft(year + '-' + month + (d ? '-' + d : ''))}>
          <option value="">全月</option>{month && options(dayCount(+year, +month), '日')}
        </Select>
      </div>
      <div className="date-actions">
        <button type="button" onClick={() => { onSelect(''); close() }}>清除日期</button>
        <button type="button" onClick={close}>取消</button>
        <button type="button" className="primary" onClick={() => { onSelect(draft); close() }}>确定</button>
      </div>
    </div>}
  </div>
}

export function Filters({ filter, catalog, linePage, update }: {
  filter: Filter; catalog: Catalog; linePage: boolean; update: (patch: Partial<Filter>) => void
}) {
  return <div className={'filters ' + (linePage ? 'for-line' : 'for-scrap')} role="group" aria-label="看板筛选">
    {linePage && <div className="line-switch" role="group" aria-label="产线">
      {lines.map(line => <button type="button" key={line} aria-pressed={filter.line === line}
        onClick={() => update({ line })}>{line}</button>)}
    </div>}
    <Period value={filter.period} years={catalog.years} onSelect={period => update({ period })} />
    <Select value={filter.shift} label="班次" onSelect={shift => update({ shift: shift as Filter['shift'] })}>
      <option value="">全部班次</option>
      {shifts.map(s => <option key={s} value={s}>{s}</option>)}
    </Select>
    {linePage && <Select value={filter.inspection} label="检测项" onSelect={inspection => update({ inspection })}>
      <option value="">全部检测项</option>
      {catalog.inspections.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
    </Select>}
  </div>
}
