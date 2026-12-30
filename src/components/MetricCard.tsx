import type { ReactNode } from 'react'
import { pct } from '../utils/format.ts'
import { useBoard } from './BoardContext.tsx'
import { Issue } from './Panel.tsx'

function Contour() {
  return <svg className="contour" aria-hidden="true" viewBox="0 0 190 132" fill="none">
    {Array.from({ length: 14 }, (_, i) =>
      <path key={i} stroke={i % 4 === 0 ? '#f4bd41' : '#78d7ff'} strokeOpacity={i % 4 === 0 ? '.42' : '.30'} strokeWidth={i % 4 === 0 ? '1' : '.8'}
        d={`M${7 + i * 5.85} ${118 - i * 1.75} C${37 + i * 3.4} ${39 - i * .3} ${115 + i * .5} ${3 + i * 1.7} 180 ${34 + i * 4.6} C${138 + i * .7} ${117 - i * 1.1} ${52 + i * 4.1} ${134 - i * 2} ${7 + i * 5.85} ${118 - i * 1.75}`} />)}
  </svg>
}

type MetricProps = {
  title: string
  name: string
  number: string
  unit?: string
  primary?: boolean
  children?: ReactNode
  definition?: string | undefined
}

export function MetricCard({ name, title, number, unit, primary, children, definition }: MetricProps) {
  const { issues, demo } = useBoard()
  const absent = number === '—'
  return <section data-field={name} className={'surface metric' + (primary ? ' hero' : '')}
    title={definition || (absent && demo ? '原稿未提供数值或计算口径' : title)}>
    {primary && <Contour />}<h2>{title}</h2>
    {issues[name] ? <Issue name={name} /> : <>
      <div className={'metric-value' + (number.length > 11 ? ' small-value' : '')}>
        <strong>{number}</strong>{unit && <span>{unit}</span>}
      </div>
      {children && <div className="metric-foot">{children}</div>}
    </>}
  </section>
}

export function ShareBar({ value, color }: { value: number | null; color: string }) {
  return <>占比 <b>{pct(value, 1)}</b><span className="share-track" aria-hidden="true">
    <i style={{ width: (value ?? 0) + '%', background: color }} /></span></>
}
