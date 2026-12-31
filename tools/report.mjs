import { readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const read = file => readFile(file, 'utf8')
const json = async file => JSON.parse(await read(file))
const esc = v => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const sha256 = buf => createHash('sha256').update(buf).digest('hex')
const kb = bytes => (bytes / 1024).toFixed(1) + ' KB'

const tap = await read('artifacts/unit.tap')
const tests = [...tap.matchAll(/^ok \d+ - (.*)$/gm)].map(m => m[1].trim())
const results = await json('artifacts/acceptance.json')
const audit = await json('artifacts/audit.json')
const versionInfo = await json('dist/version.json')
const assetNames = (await readdir('dist/assets')).sort()
const assets = []
for (const name of assetNames) {
  const buf = await readFile(join('dist/assets', name))
  assets.push({
    name,
    bytes: buf.byteLength,
    gzip: gzipSync(buf).byteLength,
    tag: /^mockSource-/.test(name) ? '模拟数据 · 按需隔离' : /^vendor-/.test(name) ? '独立依赖 · 长效缓存' : ''
  })
}
const browsers = Object.entries(results.browsers)
const offlineBuf = await readFile('浪费统计看板-百事.html')
const digest = sha256(offlineBuf)
const legacyBuf = await readFile('legacy/浪费统计看板-百事-legacy.html')
const legacyDigest = sha256(legacyBuf)
const datetime = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long', timeStyle: 'medium', timeZone: 'Asia/Shanghai' }).format(new Date(results.finished))
const count = browsers.reduce((sum, [, b]) => sum + b.layouts, 0)
const a11y = browsers.flatMap(([, r]) => Object.values(r.a11y))
const contrast = a11y.reduce((sum, r) => sum + r.contrast.checked, 0)
const minRatio = Math.min(...a11y.map(r => r.contrast.minimum ?? 21))

assert.ok(tests.length > 0 && /^# fail 0\s*$/m.test(tap) && /^# skipped 0\s*$/m.test(tap))
assert.equal(audit.metadata.vulnerabilities.total, 0)
assert.equal(results.failures.length, 0)
assert.equal(browsers.length, 2)
assert.equal(count, results.sizes.length * 3 * browsers.length)
assert(a11y.every(r => !r.violations.length && !r.contrast.failed.length && !r.contrast.unchecked.length))
assert(browsers.every(([, b]) => b.touch && b.http && b.offline && b.deployed && b.mockChunkIsolated))

const images = []
for (const [i, name, detail] of [
  ['solid', '固废分析', '4 个指标、5 张图、1 张表与智慧固废 3D 决策中枢（已移除 AI 诊断）。保留 12 类排行、两组 MTD 对比、部门堆叠图、TOP3 及 30 天趋势。'],
  ['line', '产线浪费管理', '5 个独立指标与 6 张图表。检测项、工序、其他损耗和其他固废分别读取。'],
  ['scrap', '产线 Scrap 明细', '三班占比、班次趋势、PAE% 和超重% 趋势，以及 ALL、甲、乙、丙四组瀑布图。']
]) {
  const png = await readFile('artifacts/chrome-' + i + '-1920.png')
  assert.equal(png.readUInt32BE(16), 1920)
  assert.equal(png.readUInt32BE(20), 1080)
  images.push(`<figure><figcaption><b>${name}</b>${detail}</figcaption><img alt="${name} Chrome 实际页面" width="1920" height="1080" src="data:image/png;base64,${png.toString('base64')}"></figure>`)
}
const rows = (await read('docs/SCOPE.md')).split('\n').filter(v => /^\| [SLC]\d\d /.test(v)).map(r => r.split('|').slice(1, 4).map(t => t.trim().replaceAll(String.fromCharCode(96), '')))
assert.equal(rows.length, 29)

const perfRows = browsers.map(([id, b]) => {
  const p = b.perf ?? {}
  return `<tr><td>${esc(id === 'chrome' ? 'Chrome' : 'Edge')} ${esc(b.version)}</td><td>${p.localReadyMs ?? '—'} ms</td><td>${p.domContentLoadedMs ?? '—'} ms</td><td>${p.loadMs ?? '—'} ms</td><td>${p.fcpMs ?? '—'} ms</td><td>${p.twinCanvasMs ?? '—'} ms</td><td>${p.transferBytes != null ? kb(p.transferBytes) : '—'}</td><td>${p.jsHeapMB != null ? p.jsHeapMB + ' MB' : '—'}</td></tr>`
}).join('')

const assetRows = assets.map(a =>
  `<tr><td><code>assets/${esc(a.name)}</code>${a.tag ? ` <span class="tag">${esc(a.tag)}</span>` : ''}</td><td>${kb(a.bytes)}</td><td>${kb(a.gzip)}</td></tr>`
).join('')

const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>浪费统计看板 · 百事验收报告（v${esc(versionInfo.version)}）</title>
<style>
*{box-sizing:border-box}html{color-scheme:dark;background:#030a18;color:#eef7ff;font:16px/1.7 "Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif;font-variant-numeric:tabular-nums;background-image:radial-gradient(60% 45% at 15% 0%,rgba(0,115,255,.22),transparent 65%),radial-gradient(50% 40% at 88% 4%,rgba(0,217,255,.14),transparent 62%),linear-gradient(rgba(56,178,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(56,178,255,.045) 1px,transparent 1px);background-size:100% 100%,100% 100%,44px 44px,44px 44px}
body{margin:0 auto;padding:32px 20px 60px;max-width:1140px}header{padding:32px 36px;border-radius:16px;background:linear-gradient(90deg,#00d9ff 0%,#2d96ff 42%,#ffbe29 78%,#e8294a 100%) top / 100% 3px no-repeat,linear-gradient(122deg,#002863 0%,#0049a6 55%,#006299 100%);color:white;box-shadow:0 16px 38px rgba(0,6,24,.6),0 0 28px rgba(0,130,255,.25)}
header div{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;color:#dceeff;font-size:14px}
header strong{border-left:5px solid #ffbe29;line-height:1.2;padding-left:13px;color:white;letter-spacing:.04em}
h1,h2,p,figure,figcaption{margin:0}h1{font-size:clamp(24px,3.5vw,36px);margin:18px 0 5px;line-height:1.35}
header p{max-width:860px;color:#eaf4ff}section,figure,details{margin-top:20px;padding:25px 31px;background:linear-gradient(156deg,rgba(10,27,59,.92),rgba(5,14,34,.96));box-shadow:0 10px 26px rgba(0,6,20,.5),0 0 0 1px rgba(56,178,255,.22);border-radius:12px}
.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:18px;padding:22px 30px}.metrics div{color:#9bc4ea;font-size:14px}.metrics b{display:block;font-size:30px;line-height:1.3;color:#5ceaff;font-family:"Bahnschrift","DIN Alternate","Segoe UI",sans-serif}
h2,summary{font-size:20px;font-weight:650;margin-bottom:12px;color:#f0f8ff}summary{cursor:pointer;margin:0}details[open] summary{margin-bottom:14px}
table{width:100%;text-align:left;border-collapse:collapse;font-size:14px}th,td{padding:10px;border-bottom:1px solid rgba(76,158,245,.20);vertical-align:top;overflow-wrap:anywhere}
th{color:#d3e9ff;background:rgba(0,92,185,.28)}td:first-child{font-weight:600;min-width:103px;color:#f2f9ff}tr:last-child td{border:0}
.note,small,footer{color:#9bc4ea;font-size:14px}.note{margin-top:11px}ul{padding-left:20px;margin:10px 0 0}li{margin-bottom:6px;color:#d6e9fc}
.tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:rgba(255,190,41,.16);color:#ffdf85;font-size:12px;font-weight:500}
figure{padding:0;overflow:hidden}figcaption{display:block;padding:18px 25px;color:#a5cbef;font-size:14px;border-bottom:1px solid rgba(76,158,245,.22)}
figcaption b{display:block;font-size:19px;color:#f4faff}img{width:100%;height:auto;display:block}
.pass{color:#35f2b6;font-weight:600}footer{padding:23px 4px;overflow-wrap:anywhere}code{font:13px Consolas,monospace;word-break:break-all;color:#8ee8ff}
@media(max-width:680px){body{padding:12px}header,section,details,figcaption{padding:17px}.metrics{grid-template-columns:1fr 1fr;padding:17px}.metrics b{font-size:24px}table{font-size:13px}th,td{padding:7px}td:first-child{min-width:54px}header div{gap:6px}section,figure,details{margin-top:13px}}
@media print{html{background:white;color:#142742}body{padding:0}figure,section{break-inside:avoid;background:white;box-shadow:none;border:1px solid #cbd5e1}header{background:white;color:#123ea9;box-shadow:none;border:1px solid #123ea9}header div,header p,header strong{color:#123ea9}details:not([open]){display:none}}
</style></head>
<body>
<header><div><strong>百事食品　/　浪费统计看板（百事 · v${esc(versionInfo.version)}）</strong><span>${datetime}　北京时间</span></div>
<h1>模块化 Web 应用升级验收通过</h1><p>已从单文件 HTML / esbuild 构建模式升级为可长期维护、可独立部署的 React 19 + TypeScript + Vite 8 标准工程。三页 29 项业务模块、百事官方 Logo、视觉效果、3D 数字孪生与全口径勾稽逻辑零回退，并保留离线单文件 HTML 备用交付。</p></header>
<section class="metrics"><div><b>29 / 29</b>展示模块</div><div><b>${tests.length} / ${tests.length}</b>数据与架构测试</div><div><b>${count} / ${count}</b>页面与尺寸组合</div><div><b>0</b>依赖审计发现项</div></section>
<section><h2>工程升级与验证结果</h2><table>
<thead><tr><th>检查项</th><th>证据与结论</th></tr></thead>
<tbody>
<tr><td>模块化架构</td><td>源码已拆分为 <code>app/</code>、<code>pages/</code>、<code>components/</code>、<code>charts/</code>、<code>scene/</code>、<code>services/</code>、<code>mocks/</code>、<code>config/</code>、<code>types/</code>、<code>utils/</code>、<code>styles/</code> 与 <code>assets/</code>；3D 引擎由 1,154 行单文件拆解为 6 个高内聚模块（纯计算模型 <code>buildTwinModel</code> 已纳入单测）。</td></tr>
<tr><td>数据隔离</td><td><code>src/mocks/</code> 模拟账本通过动态 <code>import()</code> 拆分为独立异步 chunk；双浏览器实测 <code>http</code> 模式下浏览器零请求加载模拟数据 chunk。预留数据库（经后端 BFF）、Excel 导入与 MES / 生产系统适配器注册表。</td></tr>
<tr><td>性能与缓存优化</td><td>已拆分 <code>vendor-react</code> 与 <code>vendor-zod</code> 长效缓存分包（均验证 <code>immutable</code>）；3D 引擎改用 <code>dt</code> 帧间隔归一化（兼容 30/60/120Hz 屏幕）并在切出标签页或滚出视口时自动停帧；复用模块级 <code>Intl.DateTimeFormat</code>；已接入 GitHub Actions CI（<code>.github/workflows/ci.yml</code>）。</td></tr>
<tr><td>版本与部署</td><td>Vite 输出带内容哈希的 <code>dist/assets/*</code> 与 <code>dist/version.json</code>（版本 <code>${esc(versionInfo.version)}</code>，基线提交 <code>${esc(versionInfo.gitCommit)}</code>）；HTML 注入 <code>&lt;meta name="app-version"&gt;</code>，提供 <code>deploy/nginx.conf</code> 与 <code>deploy/web.config</code>、<code>/healthz</code> 及环境分层配置（<code>.env.*</code> 与 <code>config.js</code>）。</td></tr>
<tr><td>功能与联动</td><td>废薯片下钻、产线切换、年 / 月 / 日、班次、检测项、图例翻页、返回与刷新恢复、键盘读图、触屏模拟及 3D 三模式（全域孪生 / 价值博弈 / 12类废料，已确认无 <code>AI 诊断</code>）全部通过。</td></tr>
<tr><td>接口容错</td><td>验证零值、空值、非法数字、部分缺失、断点、批次隔离、过期请求、401、403、3xx SSO 跳转、请求编号透传、超时、无效 JSON、非法运行时配置和恢复重试。<code>http</code> 模式绝不回退演示数据，顶栏明确标注北京时间。</td></tr>
<tr><td>浏览器</td><td>${browsers.map(([id, b]) => esc(id === 'chrome' ? 'Chrome' : 'Edge') + ' ' + esc(b.version) + '　' + b.layouts + ' 组通过').join('<br>')}</td></tr>
<tr><td>布局</td><td>22 组视口（320px–2560px，含 1920×930、1536×700、1366×640、1280×590 等办公本可视高度）× 3 页共 ${count} 组检查通过，无横向溢出、文字裁切或坐标碰撞。</td></tr>
<tr><td>可读性</td><td>两款浏览器三页默认视图 axe 扫描 0 违规；对扫描无法判定的 ${contrast} 处文本补查像素背景，最低对比度 ${minRatio.toFixed(2)}∶1。结果未涵盖全部辅助技术与真实设备。</td></tr>
<tr><td>备用 HTML</td><td>保留构建生成的离线单文件 <code>浪费统计看板-百事.html</code>（双击即用，零外部请求）与升级前原版快照 <code>legacy/浪费统计看板-百事-legacy.html</code>。</td></tr>
</tbody></table><p class="note">测试尺寸　${results.sizes.map(([w, h]) => w + '×' + h).join('　')}</p></section>
<section><h2>构建产物与性能指标</h2>
<table><thead><tr><th>静态资源</th><th>原始体积</th><th>Gzip 体积</th></tr></thead><tbody>${assetRows}</tbody></table>
<p class="note">以下性能数据采自本机回环预览（<code>dist/</code>，1280×720）与离线演示（1920×1080）实测：</p>
<table><thead><tr><th>浏览器</th><th>离线就绪</th><th>DCL</th><th>Load</th><th>FCP</th><th>3D 三模式切换</th><th>传输体积</th><th>JS 堆内存</th></tr></thead><tbody>${perfRows}</tbody></table>
<p class="note">版本元数据：<code>name=${esc(versionInfo.name)}</code>，<code>version=${esc(versionInfo.version)}</code>，<code>bundler=${esc(versionInfo.bundler)}</code>，<code>buildTime=${esc(versionInfo.buildTime)}</code>。</p></section>
<section><h2>生产接入前的确认事项</h2>
<ul>
<li>正式接口地址、权限 / SSO 策略、官方授权品牌 Logo 资产（当前使用 Wikimedia 公开官方矢量 <code>PEP_BIG.svg</code> 本地内嵌，上线前仍建议由百事品牌团队复核规范）、统计周期及产线五项指标的正式单位或分母。</li>
<li>当前演示数据为全口径闭合模拟账本（<code>sample-v2-reconciled</code>，默认窗口 <code>2026-11-16 ~ 2026-12-15</code>），严禁用于生产、绩效、财务或环保结算。</li>
<li>标准命名与映射：<code>部门1–部门4</code> 归属、检测项字典字面（含原稿 <code>包装&amp;塑料纸箱箱</code>）以及 <code>甲/乙/丙</code> 与 <code>STAX-1/PCS0</code> 映射须由工厂业务与 IT 团队联合冻结。</li>
<li>内网实机 UAT：请在目标车间工控机、电视大屏与实际反向代理环境中验证浏览器版本（Chrome/Edge &ge; 106）、CSP 响应头与 SSO 刷新行为。</li>
</ul><p class="note">前端验收不代表工厂现场验收或生产授权。</p></section>
<details><summary>29 项页面与数据字段</summary>
<table><thead><tr><th>编号</th><th>展示项</th><th>字段</th></tr></thead><tbody>
${rows.map(([id, txt, key]) => '<tr><td>' + esc(id) + '</td><td>' + esc(txt) + '</td><td><code>' + esc(key) + '</code></td></tr>').join('')}
</tbody></table></details>
<details><summary>数据与架构测试记录（${tests.length} 项）</summary>
${tests.map(test => '<p><span class="pass">通过　</span>' + esc(test) + '</p>').join('')}</details>
${images.join('\n')}
<footer>实际页面截图来自 Chrome，分辨率 1920 × 1080。源代码包的 artifacts 目录提供两款浏览器的原始记录及截图。<br>
离线备用文件（v${esc(versionInfo.version)}）SHA-256　<code>${digest}</code><br>
升级前单文件快照 SHA-256　<code>${legacyDigest}</code></footer>
</body></html>`

await writeFile('验收报告-百事.html', html, 'utf8')
console.log(JSON.stringify({ version: versionInfo.version, count, tests: tests.length, contrast, minRatio, digest, legacyDigest, assets: assets.length, bytes: Buffer.byteLength(html) }))
