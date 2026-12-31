import assert from 'node:assert/strict'
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { performance } from 'node:perf_hooks'
import { auditLayout, evidence, inspectLayout, launch, offline, openBoard, tick } from './layout.mjs'
import { sampleBoard, sampleCatalog } from '../src/mocks/sampleData.ts'
import { defaults } from '../src/utils/route.ts'
import { measureContrast } from './contrast.mjs'
import { serve } from '../tools/preview.mjs'
import { fieldNames, pages } from '../src/services/contract.ts'

const require = createRequire(import.meta.url)
const axePath = require.resolve('axe-core/axe.min.js')
const pkgVersion = JSON.parse(await readFile('package.json', 'utf8')).version
const channels = process.argv.slice(2).length ? process.argv.slice(2) : ['chrome', 'msedge']
const sizes = [[2560,1440],[1920,1080],[1920,930],[1600,900],[1536,864],[1536,700],[1440,900],[1366,768],[1366,640],[1280,720],[1280,590],
  [1180,820],[1024,768],[960,720],[820,1180],[768,1024],[600,900],[430,932],[390,844],[375,812],[360,800],[320,680]]
const report = { started: new Date().toISOString(), version: pkgVersion, sizes, browsers: {}, failures: [] }
const errors = report.failures
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const field = (p, name) => p.locator('[data-field="' + name + '"]')
const byName = (p, name) => p.getByRole('button', { name, exact: true })
const select = (p, name, value) => p.getByRole('combobox', { name, exact: true }).selectOption(value)
const waitText = async (loc, expected) => assert.equal((await loc.innerText()).trim(), expected)

async function screen(p, page) {
  await p.locator('main[data-page="' + page + '"] [data-snapshot]').waitFor()
  await tick(p)
  const keys = await p.locator('[data-field]').evaluateAll(els => els.map(el => el.dataset.field))
  assert.deepEqual(keys.sort(), fieldNames(page).sort())
  assert.equal(await p.locator('.issue,.board-error').count(), 0)
  assert(!/NaN|undefined|Infinity|Invalid Date/.test(await p.locator('main').innerText()))
}

async function accessibility(p, channel, route, record) {
  await p.addScriptTag({ path: axePath })
  const results = await p.evaluate(async () => {
    const stats = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } })
    return {
      passed: stats.passes.length,
      selectors: stats.incomplete.filter(v => v.id === 'color-contrast').flatMap(v => v.nodes.map(n => n.target[0])),
      incomplete: stats.incomplete.map(v => ({ id: v.id, count: v.nodes.length, first: v.nodes[0]?.target, reason: v.nodes[0]?.failureSummary })),
      violations: stats.violations.map(v => ({
        id: v.id, impact: v.impact, description: v.description, nodes: v.nodes.map(n => ({ target: n.target, explanation: n.failureSummary }))
      }))
    }
  })
  results.contrast = await measureContrast(p, results.selectors)
  delete results.selectors
  record.a11y[route] = results
  if (results.contrast.failed.length || results.contrast.unchecked.length) errors.push(channel + ' ' + route + ' color check ' + JSON.stringify(results.contrast))
  for (const v of results.violations) errors.push(channel + ' ' + route + ' ' + v.id + ' ' + v.nodes[0].target + ' ' + v.nodes[0].explanation)
}

async function verifyTwin(page, record) {
  const canvas = page.locator('.twin-stage canvas')
  const t0 = performance.now()
  await canvas.waitFor()
  const box = await canvas.boundingBox()
  assert(box && box.width > 120 && box.height > 120, 'TwinCore canvas dimensions invalid')
  for (const label of ['价值博弈', '12类废料', '全域孪生']) {
    await byName(page, label).click()
    await tick(page)
    assert.equal(await byName(page, label).getAttribute('aria-pressed'), 'true')
  }
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await tick(page)
  const text = await page.locator('.twin-panel').innerText()
  assert(!text.includes('AI 诊断'), 'AI 诊断 should remain removed from TwinCore')
  record.perf = { ...(record.perf ?? {}), twinCanvasMs: Math.round(performance.now() - t0) }
}

async function demo(browser, channel, record) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, locale: 'zh-CN' })
  const net = []
  page.setDefaultTimeout(10000)
  page.on('request', r => { if (/^https?:/.test(r.url())) net.push(r.url()) })
  page.on('pageerror', e => errors.push(channel + ' JS ' + e.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(channel + ' offline ' + msg.text()) })
  const start = performance.now()
  await openBoard(page, offline, 'solid')
  record.localReadyMs = Math.round(performance.now() - start)
  await screen(page, 'solid')
  assert.equal(await page.title(), '固废分析 | 浪费统计看板 · 百事')
  await verifyTwin(page, record)
  await accessibility(page, channel, 'solid', record)
  assert.equal(await page.locator('.rank-row').count(), 12)
  assert.equal(await page.locator('.rank-row i.paid').count(), 3)
  assert.equal(await page.locator('.rank-row i.recovery').count(), 9)
  assert.equal(await page.locator('tbody tr').count(), 3)
  assert.equal(await page.locator('tbody .missing').count(), 0)
  await waitText(field(page, 'monthlyWeight').locator('strong'), '9,176.6')
  await waitText(field(page, 'resaleRecovery').locator('strong'), '4,510.0')
  assert.equal(await page.locator('.stack .plot svg rect').count(), 72)
  assert.equal(await page.locator('.daily svg circle').count(), 30)
  const legend = field(page, 'deptCategoryStacks')
  await byName(page, '下一页图例').click()
  assert((await legend.innerText()).includes('2 / 2'))
  assert((await legend.innerText()).includes('塑料膜'))
  await byName(page, '上一页图例').click()
  assert((await legend.innerText()).includes('1 / 2'))
  const plot = field(page, 'wasteLast30Days').locator('.plot')
  await plot.focus()
  await plot.press('Home')
  assert((await plot.innerText()).includes('2026-11-16'))
  await plot.press('End')
  assert((await plot.innerText()).includes('2026-12-15'))
  await plot.press('Escape')
  assert.equal(await plot.locator('[role=tooltip]').count(), 0)
  await page.locator('a.rank-row').click()
  await screen(page, 'line')
  await accessibility(page, channel, 'line', record)
  assert.equal(await page.locator('.metric').count(), 5)
  assert.deepEqual(await page.locator('.metric strong').allInnerTexts(), ['5,317.00','9.16','22.70','77.30','58.27'])
  assert.equal(await field(page, 'otherLossBreakdown').locator('li').count(), 5)
  await waitText(field(page, 'chipByProcess').locator('strong').last(), '1,175.9')
  await byName(page, 'STAX-1').click()
  await screen(page, 'line')
  await waitText(field(page, 'totalWaste').locator('strong'), '3,859.60')
  await waitText(field(page, 'chipByProcess').locator('strong').last(), '829')
  const date = page.locator('.date-trigger')
  await date.click()
  await select(page, '年份', '2024')
  await byName(page, '确定').click()
  await screen(page, 'line')
  await waitText(date, '2024年')
  await date.click()
  await select(page, '月份', '02')
  await byName(page, '确定').click()
  await screen(page, 'line')
  await waitText(date, '2024年2月')
  await date.click()
  assert.equal(await page.locator('select[aria-label="日期"] option').count(), 30)
  await select(page, '日期', '29')
  await byName(page, '确定').click()
  await screen(page, 'line')
  await waitText(date, '2024年2月29日')
  await date.click()
  await select(page, '年份', '2025')
  await select(page, '月份', '02')
  assert.equal(await page.locator('select[aria-label="日期"] option').count(), 29)
  await page.keyboard.press('Escape')
  await waitText(date, '2024年2月29日')
  await select(page, '班次', '乙班')
  await select(page, '检测项', 'pae')
  await screen(page, 'line')
  assert.equal(await field(page, 'chipByInspection').locator('li').count(), 1)
  await waitText(field(page, 'chipByInspection').locator('strong').last(), '100.00%')
  await page.getByRole('navigation').getByText('Scrap 明细').click()
  await screen(page, 'scrap')
  assert(!page.url().includes('inspection='))
  assert(page.url().includes('line=STAX-1'))
  assert.equal(await page.locator('select[aria-label=班次]').inputValue(), '乙班')
  await waitText(date, '2024年2月29日')
  assert.equal(await page.locator('.bridge').count(), 4)
  assert.equal(await page.locator('.bridge .empty').count(), 2)
  assert.equal(await field(page, 'shiftShares').locator('li').count(), 1)
  assert((await field(page, 'shiftShares').innerText()).includes('乙班'))
  await page.goBack()
  await screen(page, 'line')
  assert.equal(await page.locator('[aria-label=检测项]').inputValue(), 'pae')
  await page.reload()
  await screen(page, 'line')
  assert.equal(await page.locator('[aria-label=检测项]').inputValue(), 'pae')
  await date.click()
  await byName(page, '清除日期').click()
  await screen(page, 'line')
  assert(!page.url().includes('period='))
  await openBoard(page, offline, 'scrap')
  await screen(page, 'scrap')
  await accessibility(page, channel, 'scrap', record)
  assert.deepEqual(await page.locator('.bridge-col.total strong').allInnerTexts(), ['2.78%','2.89%','2.56%','2.84%'])
  assert.equal(await field(page, 'waterfalls.乙班').locator('.bridge-col').count(), 6)
  assert.equal(await field(page, 'waterfalls.甲班').locator('.bridge-col').count(), 6)
  assert.equal(await page.locator('.scrap-grid .plot').count(), 3)
  assert.deepEqual(net, [])
  await page.close()
  record.offline = true
}

async function deployed(browser, channel, record) {
  const { server, url } = await serve(0)
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN' })
  p.setDefaultTimeout(5000)
  p.on('pageerror', e => errors.push(channel + ' deployed ' + e.message))
  p.on('console', msg => { if (msg.type() === 'error') errors.push(channel + ' deployed ' + msg.text()) })
  const network = []
  const caches = new Map()
  p.on('request', r => network.push(r.url()))
  p.on('response', r => { if (r.url().startsWith(url)) caches.set(r.url().slice(url.length), r.headers()['cache-control'] ?? '') })
  try {
    await p.addInitScript(() => {
      window.blocked = []
      document.addEventListener('securitypolicyviolation', e => window.blocked.push(e.violatedDirective))
    })
    await openBoard(p, url, 'solid')
    const metaVersion = await p.locator('meta[name="app-version"]').getAttribute('content')
    assert.equal(metaVersion, pkgVersion)
    const healthRes = await fetch(url + 'healthz')
    assert.equal(healthRes.status, 200)
    const verRes = await fetch(url + 'version.json')
    assert.equal(verRes.status, 200)
    assert.equal(verRes.headers.get('cache-control'), 'no-store')
    const verJson = await verRes.json()
    assert.equal(verJson.version, pkgVersion)
    assert.equal(verJson.bundler, 'vite')
    const perf = await p.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0]
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]
      const res = performance.getEntriesByType('resource')
      const mem = performance.memory
      return {
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        loadMs: nav ? Math.round(nav.loadEventEnd) : null,
        fcpMs: fcp ? Math.round(fcp.startTime) : null,
        transferBytes: res.reduce((s, r) => s + (r.transferSize || 0), 0) + (nav?.transferSize || 0),
        jsHeapMB: mem ? Number((mem.usedJSHeapSize / 1048576).toFixed(2)) : null
      }
    })
    record.perf = { ...(record.perf ?? {}), ...perf }
    for (const route of pages) {
      await p.locator('nav a').nth(pages.indexOf(route)).click()
      await screen(p, route)
      assert((await p.evaluate(() => document.documentElement.scrollHeight)) <= 721)
    }
    assert.deepEqual(await p.evaluate(() => window.blocked), [])
    assert(network.every(item => item.startsWith(url) || item.startsWith('data:')))
    const jsEntry = [...caches.keys()].find(k => /^assets\/index-[A-Za-z0-9_-]+\.js$/.test(k))
    const cssEntry = [...caches.keys()].find(k => /^assets\/index-[A-Za-z0-9_-]+\.css$/.test(k))
    const reactVendor = [...caches.keys()].find(k => /^assets\/vendor-react-[A-Za-z0-9_-]+\.js$/.test(k))
    const zodVendor = [...caches.keys()].find(k => /^assets\/vendor-zod-[A-Za-z0-9_-]+\.js$/.test(k))
    assert(jsEntry && cssEntry && reactVendor && zodVendor && caches.has('config.js'))
    assert((caches.get(jsEntry) ?? '').includes('immutable'))
    assert((caches.get(cssEntry) ?? '').includes('immutable'))
    assert((caches.get(reactVendor) ?? '').includes('immutable'))
    assert((caches.get(zodVendor) ?? '').includes('immutable'))
    assert.equal(caches.get('config.js'), 'no-store')
    assert.equal(caches.get(''), 'no-store')
    record.deployed = true
  } finally {
    await p.close()
    server.closeAllConnections()
    await new Promise(done => server.close(done))
  }
}

async function touch(browser, record) {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => errors.push('touch ' + e.message))
  await openBoard(page, offline, 'solid')
  await page.locator('a.rank-row').tap()
  await screen(page, 'line')
  await byName(page, 'STAX-1').tap()
  await screen(page, 'line')
  await page.locator('.date-trigger').tap()
  const bounds = await page.locator('.date-pop').boundingBox()
  assert(bounds.x >= 0 && bounds.x + bounds.width <= 390)
  await select(page, '年份', '2025')
  await byName(page, '确定').tap()
  await page.waitForURL(/period=2025(?:&|$)/)
  await screen(page, 'line')
  await waitText(page.locator('.date-trigger'), '2025年')
  await page.getByRole('navigation').getByText('Scrap 明细').tap()
  await screen(page, 'scrap')
  await waitText(page.locator('.date-trigger'), '2025年')
  assert.equal(await page.locator('.bridge').count(), 4)
  await page.close()
  record.touch = true
}

// A loopback-only fixture server. It runs solely for the test and is not deployed.
async function fixtureServer() {
  const calls = []
  const assetRequests = []
  const files = new Map()
  for (const name of await readdir('dist')) {
    if (['index.html', 'version.json', 'THIRD-PARTY-NOTICES.txt'].includes(name)) {
      files.set('/' + name, await readFile(join('dist', name)))
    }
  }
  for (const name of await readdir(join('dist', 'assets'))) {
    files.set('/assets/' + name, await readFile(join('dist', 'assets', name)))
  }
  const mockChunkExists = [...files.keys()].some(k => /^\/assets\/mockSource-[A-Za-z0-9_-]+\.js$/.test(k))
  const scenario = { kind: 'normal' }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const path = url.pathname === '/' ? '/index.html' : url.pathname
    if (files.has(path)) {
      assetRequests.push(path)
      const type = path.endsWith('html') ? 'text/html' : path.endsWith('css') ? 'text/css' : path.endsWith('json') ? 'application/json' : path.endsWith('txt') ? 'text/plain' : 'text/javascript'
      return res.writeHead(200, { 'content-type': type + '; charset=utf-8' }).end(files.get(path))
    }
    if (path === '/config.js') return res.writeHead(200, { 'content-type': 'text/javascript' })
      .end('window.WASTE_DASHBOARD_CONFIG={mode:"http",apiBase:"/api/waste/v1",timeoutMs:1300}')
    if (!path.startsWith('/api/waste/v1/')) return res.writeHead(404).end()
    calls.push(url)
    const route = path.split('/').at(-1)
    const json = body => res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body))
    if (route === 'options') return scenario.kind === 'no-options' ? res.writeHead(503).end() : json(sampleCatalog)
    if (!pages.includes(route)) return res.writeHead(404).end()
    const f = { ...defaults, ...Object.fromEntries(url.searchParams.entries()) }
    const packet = structuredClone(sampleBoard(route, f))
    packet.snapshotId = 'fixture-' + route
    const d = packet.data
    if (route === 'solid') {
      d.monthlyWeight = { weightKg: 0, momPct: 0 }
      d.categoryCount = 0
      d.top3.rows[0].warehouseT = 0
      d.wasteLast30Days.series[0].values[4] = null
      d.categoryRanking[2].label = '<img src=x onerror=alert(1)>'
    }
    if (route === 'line') {
      d.totalWaste = { value: f.line === 'STAX-1' ? 814.25 : 562.11, unit: 'kg' }
      d.potatoStarchSharePct = { value: 0 }
      d.beforeFryerSharePct = { value: 11.89 }
      d.afterSsnSharePct = { value: 26 }
      d.otherLossSharePct = { value: 14.32 }
      d.otherLossBreakdown = [{ id: 'a', label: '示例一', sharePct: 40 }, { id: 'b', label: '示例二', sharePct: 60 }]
    }
    if (route === 'scrap') d.shiftShares = ['甲班', '乙班', '丙班'].map((label, i) => ({ id: label, label, sharePct: [40, 25, 35][i] }))
    if (scenario.kind === 'partial') delete d.categoryCount
    if (scenario.kind === 'empty') for (const k of Object.keys(d)) d[k] = null
    if (scenario.kind === 'auth') return res.writeHead(403, { 'x-request-id': 'req-403' }).end()
    if (scenario.kind === 'unauth') return res.writeHead(401, { 'x-request-id': 'req-401' }).end()
    if (scenario.kind === 'sso-redirect') return res.writeHead(302, { location: '/login' }).end()
    if (scenario.kind === 'bad-json') return res.writeHead(200).end('}{')
    if (scenario.kind === 'timeout') await pause(1550)
    if (scenario.kind === 'race' && f.line === 'STAX-1') await pause(540)
    if (scenario.kind === 'invalid') return json({ bad: true })
    return json(packet)
  })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  return { server, calls, assetRequests, mockChunkExists, scenario, url: 'http://127.0.0.1:' + server.address().port + '/' }
}

async function http(browser, channel, record) {
  const { server, calls, assetRequests, mockChunkExists, scenario, url } = await fixtureServer()
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
  p.setDefaultTimeout(5200)
  p.on('pageerror', e => errors.push(channel + ' api ' + e.message))
  try {
    await openBoard(p, url, 'solid')
    await screen(p, 'solid')
    await waitText(field(p, 'monthlyWeight').locator('strong'), '0.0')
    await waitText(field(p, 'categoryCount').locator('strong'), '0')
    await waitText(p.locator('tbody tr').first().locator('td').last(), '0.00')
    assert.equal(await p.locator('main img').count(), 0)
    assert.equal(await p.locator('.daily polyline').count(), 2)
    assert.equal(await p.locator('.demo-mark').count(), 0)
    assert((await p.locator('.source-note').innerText()).includes('北京时间'))
    await p.locator('a.rank-row').click()
    await screen(p, 'line')
    await waitText(field(p, 'totalWaste').locator('strong'), '562.11')
    await waitText(field(p, 'potatoStarchSharePct').locator('strong'), '0.00')
    await waitText(field(p, 'afterSsnSharePct').locator('strong'), '26.00')
    assert.equal(await field(p, 'otherLossBreakdown').locator('li').count(), 2)
    scenario.kind = 'race'
    const wait = p.waitForRequest(r => r.url().includes('/line?line=STAX-1'))
    await byName(p, 'STAX-1').click()
    await wait
    await byName(p, 'PCS0').click()
    await screen(p, 'line')
    await pause(610)
    await waitText(field(p, 'totalWaste').locator('strong'), '562.11')
    scenario.kind = 'normal'
    await select(p, '班次', '甲班')
    await select(p, '检测项', 'film')
    await screen(p, 'line')
    assert.equal(calls.at(-1).searchParams.get('inspection'), 'film')
    assert.equal(calls.at(-1).searchParams.get('shift'), '甲班')
    await p.getByRole('navigation').getByText('Scrap 明细').click()
    await screen(p, 'scrap')
    assert(!calls.at(-1).searchParams.has('inspection'))
    assert.equal(calls.at(-1).searchParams.get('shift'), '甲班')
    await waitText(field(p, 'shiftShares').locator('li strong').first(), '40.00%')
    await p.getByRole('navigation').getByText('固废分析').click()
    await screen(p, 'solid')
    assert.equal(calls.at(-1).search, '')
    scenario.kind = 'partial'
    await p.reload()
    await p.locator('.issue').waitFor()
    assert.equal(await p.locator('.issue').count(), 1)
    assert.equal(await p.locator('.rank-row').count(), 12)
    scenario.kind = 'normal'
    await byName(p, '重试').click()
    await screen(p, 'solid')
    scenario.kind = 'empty'
    await p.reload()
    await screen(p, 'solid')
    assert.equal(await p.locator('.empty').count(), 6)
    await waitText(field(p, 'monthlyWeight').locator('strong'), '—')
    for (const [kind, expected] of [
      ['unauth', '登录已过期或未登录'],
      ['auth', '无权访问该数据'],
      ['sso-redirect', '会话已过期或接口发生跳转'],
      ['bad-json', '接口响应不是有效 JSON'],
      ['invalid', '接口响应结构异常'],
      ['timeout', '请求超时']
    ]) {
      scenario.kind = kind
      await p.reload()
      await p.locator('.board-error').waitFor()
      const msg = await p.locator('.board-error').innerText()
      assert(msg.includes(expected), kind + ': ' + msg)
      if (kind === 'unauth') assert(msg.includes('req-401'))
      if (kind === 'auth') assert(msg.includes('req-403'))
      assert.equal(await p.locator('[data-field]').count(), 0)
      assert.equal(await p.locator('.demo-mark').count(), 0)
    }
    scenario.kind = 'normal'
    await byName(p, '重新加载').click()
    await screen(p, 'solid')
    scenario.kind = 'no-options'
    await p.goto(url + '#/line')
    await p.reload()
    await p.locator('.board-error').waitFor()
    scenario.kind = 'normal'
    await byName(p, '重新加载').click()
    await screen(p, 'line')
    const layout = await inspectLayout(p)
    assert.equal(layout.actual.w, 1440)
    assert(mockChunkExists, 'Expected lazy mockSource chunk in dist/assets')
    assert(!assetRequests.some(a => /mockSource/i.test(a)), 'mockSource chunk must never be loaded in http mode')
    record.mockChunkIsolated = true
    record.http = true
    record.requests = calls.length
  } finally {
    await p.close()
    server.closeAllConnections()
    await new Promise(done => server.close(done))
  }
}

await mkdir(evidence, { recursive: true })
for (const channel of channels) {
  const record = report.browsers[channel] = { a11y: {}, offline: false, touch: false, http: false, deployed: false, mockChunkIsolated: false, layouts: 0 }
  const browser = await launch(channel)
  record.version = browser.version()
  try {
    for (const check of [demo, touch, http, deployed]) {
      try {
        if (check === touch) await check(browser, record)
        else await check(browser, channel, record)
        console.log(channel, check.name, 'PASS')
      } catch (error) {
        errors.push(channel + ' ' + check.name + ' ' + error.stack)
        console.error(channel, check.name, 'FAIL', error.message)
      }
    }
  } finally { await browser.close() }
  const { problems, result } = await auditLayout(channel, sizes)
  errors.push(...problems)
  for (const item of result) {
    const { viewport: v, actual, route, clipped, collision, rects } = item
    const single = v.w >= 1280 && v.h >= Math.floor(v.w * 9 / 16)
    if ((actual.w > v.w + 1) || (single && actual.h > v.h + 2) || clipped.length || collision.length ||
      rects.length !== fieldNames(route).length || rects.some(r => r.x < 0 || r.x + r.width > v.w + 1)) {
      errors.push(channel + ' ' + route + ' ' + v.w + '×' + v.h + ' layout ' + JSON.stringify({ actual, clipped, collision }))
    } else record.layouts++
  }
  await writeFile(join(evidence, 'acceptance.json'), JSON.stringify(report, null, 2))
}
report.finished = new Date().toISOString()
await writeFile(join(evidence, 'acceptance.json'), JSON.stringify(report, null, 2))
if (errors.length) { console.error('FAIL', errors.length, errors.slice(0, 6)); process.exitCode = 1 }
else console.log('PASS', Object.keys(report.browsers).length, 'browsers;', sizes.length * 3 * channels.length, 'layouts')
