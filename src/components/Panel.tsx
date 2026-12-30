import { useId } from 'react'
import type { ReactNode } from 'react'
import { useBoard } from './BoardContext.tsx'

export function Chevron({ direction = 'down' }: { direction?: 'left' | 'right' | 'down' }) {
  return <svg className={'chevron ' + direction} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

export function Mark({ color }: { color: string }) {
  return <i aria-hidden="true" className="mark" style={{ background: color }} />
}

export function Empty({ children = '暂无数据' }: { children?: ReactNode }) {
  return <div className="empty">{children}</div>
}

export function Issue({ name }: { name: string }) {
  const { issues, retry } = useBoard()
  return <div role="status" className="issue"><span>{issues[name]}</span>
    <button type="button" onClick={retry}>重试</button></div>
}

export function Panel({ name, title, extra, children, className = '' }: {
  name: string; title: string; extra?: ReactNode; children: ReactNode; className?: string
}) {
  const { issues } = useBoard()
  const id = useId()
  return <section data-field={name} aria-labelledby={id} className={'panel surface ' + className}>
    <div className="panel-heading"><h2 id={id}>{title}</h2>{extra}</div>
    {issues[name] ? <Issue name={name} /> : children ?? <Empty />}
  </section>
}
