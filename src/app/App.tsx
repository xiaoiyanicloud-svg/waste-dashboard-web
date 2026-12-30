import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { BoardContext } from '../components/BoardContext.tsx'
import { Filters } from '../components/Filters.tsx'
import { LinePage } from '../pages/LinePage.tsx'
import { ScrapPage } from '../pages/ScrapPage.tsx'
import { SolidPage } from '../pages/SolidPage.tsx'
import { failureText } from '../services/index.ts'
import { pages } from '../types/waste.ts'
import type { Board, Catalog, DataSource, Filter, Page, Snapshot } from '../types/waste.ts'
import { defaults, parseRoute, routeFor } from '../utils/route.ts'
import { Brand } from './Brand.tsx'
import { ErrorBoundary, Failure } from './ErrorBoundary.tsx'
import { Loading } from './Loading.tsx'

const nav = { solid: '固废分析', line: '产线浪费', scrap: 'Scrap 明细' }
const titles = { solid: '废料统计看板', line: '产线浪费管理看板', scrap: '产线 Scrap 明细看板' }

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

type RequestState = { key: string; packet?: Snapshot<Page>; error?: string }

export function App({ source }: { source: DataSource }) {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  const { page, filter: raw } = useMemo(() => parseRoute(hash), [hash])
  const [catalog, setCatalog] = useState<Catalog>()
  const [optionError, setOptionError] = useState('')
  const [reloadOptions, setReloadOptions] = useState(0)
  const [state, setState] = useState<RequestState>({ key: '' })
  const [attempt, setAttempt] = useState(0)
  const last = useRef<Filter>(defaults)
  const main = useRef<HTMLElement>(null)
  const needCatalog = page !== 'solid'

  useEffect(() => {
    if (!needCatalog || catalog) return
    const request = new AbortController()
    setOptionError('')
    source.catalog(request.signal).then(result => {
      if (!request.signal.aborted) setCatalog(result)
    }).catch(e => { if (!request.signal.aborted) setOptionError(failureText(e)) })
    return () => request.abort()
  }, [catalog, source, needCatalog, reloadOptions])

  const filter = useMemo(() => ({
    ...raw,
    period: raw.period && catalog && !catalog.years.includes(Number(raw.period.slice(0, 4))) ? '' : raw.period,
    inspection: raw.inspection && catalog && !catalog.inspections.some(i => i.id === raw.inspection) ? '' : raw.inspection
  }), [catalog, raw])

  useEffect(() => {
    if (page !== 'solid') last.current = { ...filter, inspection: page === 'line' ? filter.inspection : last.current.inspection }
  }, [page, filter])

  function href(target: Page) {
    const shared = page === 'solid' ? last.current : filter
    const inspection = page === 'line' ? filter.inspection : last.current.inspection
    return routeFor(target, { ...shared, inspection })
  }

  const update = (patch: Partial<Filter>) => {
    const next = routeFor(page, { ...filter, ...patch })
    if (next !== location.hash) location.hash = next
  }

  useEffect(() => {
    document.title = (page === 'solid' ? '固废分析' : titles[page] + ' · ' + filter.line) + ' | 浪费统计看板 · 百事'
    window.scrollTo(0, 0)
  }, [page, filter.line])

  const key = routeFor(page, filter) + '#' + attempt
  const ready = !needCatalog || !!catalog

  useEffect(() => {
    if (!ready) return
    const request = new AbortController()
    setState({ key })
    source.board(page, filter, request.signal).then(packet => {
      if (!request.signal.aborted) setState({ key, packet })
    }).catch(e => {
      if (!request.signal.aborted) setState({ key, error: failureText(e) })
    })
    return () => request.abort()
  }, [ready, source, page, filter, key])

  const retry = () => {
    if (optionError) { setOptionError(''); setReloadOptions(v => v + 1) }
    setAttempt(v => v + 1)
  }

  const packet = key === state.key ? state.packet : undefined
  const error = (needCatalog && optionError) || (key === state.key && state.error)
  const demo = source.mode === 'mock'

  return <>
    <button type="button" className="skip" onClick={() => main.current?.focus()}>跳到看板内容</button>
    <header className="masthead">
      <Brand />
      <nav aria-label="主导航">
        {pages.map(p => <a key={p} href={href(p)} aria-current={p === page ? 'page' : undefined}>{nav[p]}</a>)}
      </nav>
      {!demo && packet && <div className="source-note">
        <time dateTime={packet.asOf}>数据截至 {new Intl.DateTimeFormat('zh-CN', {
          timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
        }).format(new Date(packet.asOf))}（北京时间）</time>
      </div>}
    </header>
    <main ref={main} tabIndex={-1} data-page={page} aria-label={titles[page]}>
      <div className="toolbar">
        <div className="page-title"><h1>{titles[page]}</h1>
          {page === 'solid' && <span>固废分析</span>}
          {page === 'scrap' && <span className="line-context">{filter.line}</span>}
        </div>
        {needCatalog && catalog && <Filters key={page} filter={filter} linePage={page === 'line'}
          catalog={catalog} update={update} />}
      </div>
      <div className="board" aria-busy={!packet && !error} data-snapshot={packet?.snapshotId}>
        {error ? <Failure message={error} retry={retry} /> : !packet ? <Loading page={page} /> :
          <BoardContext.Provider value={{ demo, issues: packet.issues, retry }}>
            <ErrorBoundary key={key}>
              {page === 'solid' ? <SolidPage data={packet.values as Board<'solid'>} link={href('line')} /> :
                page === 'line' ? <LinePage data={packet.values as Board<'line'>} /> :
                  <ScrapPage data={packet.values as Board<'scrap'>} />}
            </ErrorBoundary>
          </BoardContext.Provider>}
      </div>
    </main>
  </>
}
