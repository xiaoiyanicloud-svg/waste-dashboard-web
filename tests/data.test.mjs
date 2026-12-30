import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogSchema, decode, fieldNames, pages, pickValue, groups, lines, shifts } from '../src/services/contract.ts'
import { ADAPTER_REGISTRY, createSource, decodeEnvelopeToSnapshot } from '../src/services/index.ts'
import { resolveAppConfig } from '../src/config/appConfig.ts'
import { sampleBoard, sampleCatalog } from '../src/mocks/sampleData.ts'
import { defaults, parseRoute, routeFor, queryFor, validPeriod, dayCount } from '../src/utils/route.ts'
import { range, segments, evenlySpaced, parts } from '../src/charts/geometry.ts'
import { buildTwinModel } from '../src/scene/model.ts'

test('01 原型 29 个展示项与接入字段双向一致',()=>{
  assert.deepEqual(pages.map(p=>fieldNames(p).length),[10,11,8])
  const all=pages.flatMap(p=>fieldNames(p))
  assert.equal(new Set(all).size,29)
  for(const page of pages){
    const packet=sampleBoard(page,defaults)
    const view=decode(page,packet)
    assert.deepEqual(view.issues,{})
    for(const key of fieldNames(page)){
      assert.notEqual(pickValue(packet.data,key),undefined)
      assert.deepEqual(view.values[key],pickValue(packet.data,key))
    }
  }
})
test('02 日期允许年/月/日三种精度，并验证闰年、月份边界',()=>{
  for(const period of ['2024','2025-01','2024-02-29','2025-12-31','2000-02-29'])assert.ok(validPeriod(period))
  for(const period of ['2024-13','2025-02-29','2025-02-00','2024-1-01','2025-00','2025-04-31','1900-02-29','2026-12-31Z'])assert.ok(!validPeriod(period))
  assert.equal(dayCount(2024,2),29)
  assert.equal(dayCount(2025,2),28)
})
test('03 筛选跨页时只传递生效参数，固废页不携带产线条件',()=>{
  const f={line:'STAX-1',period:'2025-11-06',shift:'乙班',inspection:'pae'}
  assert.deepEqual(parseRoute(routeFor('line',f)),{page:'line',filter:f})
  assert.deepEqual(parseRoute(routeFor('scrap',f)).filter,{...f,inspection:''})
  assert.deepEqual([...queryFor('solid',f)],[])
  assert.equal(routeFor('solid',f),'#/solid')
  assert.deepEqual(parseRoute('#/invalid'),{page:'solid',filter:defaults})
  assert.deepEqual(parseRoute('#/line?period=bad&shift=foo&line=1&inspection=%3Cscript%3E').filter,defaults)
})
test('04 固废页全口径闭合：总重、付费、回收、MTD、堆叠、TOP3 与 30 天趋势严格勾稽',()=>{
  const {values:s}=decode('solid',sampleBoard('solid',defaults))
  assert.equal(s.monthlyWeight.weightKg,9176.6)
  assert.equal(s.monthlyWeight.momPct,4.6)
  assert.deepEqual(s.paidDisposal,{weightKg:4666.6,sharePct:50.9})
  assert.deepEqual(s.resaleRecovery,{weightKg:4510.0,sharePct:49.1})
  assert.equal(Math.round((s.paidDisposal.weightKg+s.resaleRecovery.weightKg)*10),91766)
  assert.equal(s.categoryCount,s.categoryRanking.length)
  assert.equal(s.categoryRanking[0].id,'chips')
  assert.equal(s.categoryRanking[0].treatment,'paid')
  assert.equal(s.categoryRanking.reduce((a,b)=>a+Math.round(b.weightKg*10),0),91766)
  assert.equal(s.categoryRanking.filter(r=>r.treatment==='paid').reduce((a,b)=>a+Math.round(b.weightKg*10),0),46666)
  assert.equal(s.categoryRanking.filter(r=>r.treatment==='recovery').reduce((a,b)=>a+Math.round(b.weightKg*10),0),45100)
  // 30天趋势合计 = 月度总重
  assert.equal(s.wasteLast30Days.labels.length,30)
  assert.equal(s.wasteLast30Days.labels[0],'2026-11-16')
  assert.equal(s.wasteLast30Days.labels.at(-1),'2026-12-15')
  const total30=s.wasteLast30Days.series[0].values.reduce((a,v)=>a+Math.round(v*10),0)
  assert.equal(total30,91766)
  // MTD 环保 + 回收合计 = 近 15 天（12/01 ~ 12/15）总重，保留原稿部门1–4与系列名
  const mtd15=s.wasteLast30Days.series[0].values.slice(15).reduce((a,v)=>a+Math.round(v*10),0)
  assert.deepEqual(s.disposalMtdByDept.labels,['部门1','部门2','部门3','部门4'])
  assert.deepEqual(s.recoveryMtdByDept.labels,['部门1','部门2','部门3','部门4'])
  assert.deepEqual(s.disposalMtdByDept.series.map(r=>r.label),['废土豆','皮渣','废淀粉'])
  assert.deepEqual(s.recoveryMtdByDept.series.map(r=>r.label),['废薯片','塑料','废纸箱'])
  const mtdPaid=s.disposalMtdByDept.series.flatMap(r=>r.values).reduce((a,v)=>a+Math.round(v*10),0)
  const mtdRec=s.recoveryMtdByDept.series.flatMap(r=>r.values).reduce((a,v)=>a+Math.round(v*10),0)
  assert.equal(mtdPaid+mtdRec,mtd15)
  assert.notDeepEqual(s.disposalMtdByDept.series.map(r=>r.values),s.recoveryMtdByDept.series.map(r=>r.values))
  // TOP3 与排行前 3 名完全对应，生产+仓库(t) 与堆叠图一致
  assert.equal(s.top3.rows.length,3)
  assert.deepEqual(s.top3.rows.map(r=>r.id),['chips','paper','bags'])
  assert.equal(s.top3.rows[0].productionT+s.top3.rows[0].warehouseT,3.83)
  for(const series of s.deptCategoryStacks.series){
    const row=s.categoryRanking.find(r=>r.id===series.id)
    assert.equal(Math.round(row.weightKg*10),series.values.reduce((a,v)=>a+Math.round(10*v),0))
  }
})
test('05 跨页全口径闭合：PCS0+STAX-1=全厂、工序=30天废薯片、瀑布图分项=总计且ALL为加权平均',()=>{
  const pcs=decode('line',sampleBoard('line',defaults)).values
  const stax=decode('line',sampleBoard('line',{...defaults,line:'STAX-1'})).values
  assert.equal(Math.round((pcs.totalWaste.value+stax.totalWaste.value)*10),91766)
  const pcsChips=pcs.chipByProcess.reduce((a,r)=>a+Math.round(r.weightKg*10),0)
  const staxChips=stax.chipByProcess.reduce((a,r)=>a+Math.round(r.weightKg*10),0)
  assert.equal(pcsChips+staxChips,38252)
  assert.equal(pcsChips,pcs.chipLast30Days.series[0].values.reduce((a,v)=>a+Math.round(v*10),0))
  assert.equal(staxChips,stax.chipLast30Days.series[0].values.reduce((a,v)=>a+Math.round(v*10),0))
  assert.equal(pcs.otherLossSharePct.value,pcs.chipVsOtherSolid[1].sharePct)
  assert.equal(Math.round((pcs.beforeFryerSharePct.value+pcs.afterSsnSharePct.value)*100),10000)
  assert.equal(pcs.otherLossBreakdown.reduce((a,b)=>a+Math.round(b.sharePct*100),0),10000)
  // Scrap 瀑布图：所有组 5 步，每组 steps 之和严格等于 totalPct，且日期统一截止 12-15
  const s=decode('scrap',sampleBoard('scrap',defaults)).values
  assert.deepEqual(s.shiftShares.map(r=>r.sharePct),[37.5,29.17,33.33])
  assert.equal(s.shiftShares.reduce((a,b)=>a+Math.round(b.sharePct*100),0),10000)
  assert.equal(s.paeTrend.labels.length,12)
  assert.equal(s.overweightTrend.labels.length,12)
  assert.deepEqual(s.paeTrend.labels,s.overweightTrend.labels)
  assert.equal(s.paeTrend.labels.at(-1),'2026-12-15')
  for(const g of groups){
    const wf=s['waterfalls.'+g]
    assert.equal(wf.steps.length,5)
    assert.equal(wf.steps.reduce((a,v)=>a+Math.round(v.sharePct*100),0),Math.round(wf.totalPct*100))
  }
  assert.deepEqual(groups.map(g=>s['waterfalls.'+g].totalPct),[2.78,2.89,2.56,2.84])
})
test('06 所有示例筛选组合均满足字段结构，月份锚点正确',()=>{
  assert.ok(catalogSchema.safeParse(sampleCatalog).success)
  const items=['',...sampleCatalog.inspections.map(r=>r.id)]
  const periods=['','2025','2026-04','2024-02','2025-01-01','2025-12-15']
  for (const line of lines) for (const shift of ['',...shifts]) for (const period of periods){
    for (const inspection of items){
      const state=decode('line',sampleBoard('line',{line,shift,period,inspection}))
      assert.deepEqual(state.issues,{})
      assert.equal(state.values.chipLast30Days.labels.length,30)
      if(period==='2024-02')assert.equal(state.values.chipLast30Days.labels.at(-1),'2024-02-29')
      if(period==='2025-01-01')assert.equal(state.values.chipLast30Days.labels[0],'2024-12-03')
      if(inspection)assert.equal(state.values.chipByInspection[0].sharePct,100)
    }
    const scrap=decode('scrap',sampleBoard('scrap',{line,shift,period,inspection:''}))
    assert.deepEqual(scrap.issues,{})
    assert.equal(scrap.values.shiftWasteTrend.series.length,shift?1:3)
    if(shift)assert.deepEqual(scrap.values.shiftShares,[{id:shift,label:shift,sharePct:100}])
  }
})
test('07 非数字、负重量、超范围比例、重复分类和缺失模块单独报错，零值有效',()=>{
  const data=structuredClone(sampleBoard('solid',defaults))
  data.data.monthlyWeight={weightKg:0,momPct:-2.2}
  data.data.categoryCount=0
  data.data.paidDisposal={weightKg:'0',sharePct:0}
  data.data.resaleRecovery={weightKg:-1,sharePct:101}
  data.data.wasteLast30Days.series[0].values.pop()
  data.data.categoryRanking[1].id=data.data.categoryRanking[0].id
  delete data.data.top3
  const {issues,values}=decode('solid',data)
  assert.deepEqual(Object.keys(issues).sort(),['paidDisposal','resaleRecovery','wasteLast30Days','categoryRanking','top3'].sort())
  assert.equal(values.monthlyWeight.weightKg,0)
  assert.equal(values.categoryCount,0)
  assert.equal(values.paidDisposal,null)
  assert.equal(values.deptCategoryStacks.series.length,12)
  assert.throws(()=>decode('line',{data:{}}))
})
test('08 接口模式严格校验，配置缺失时不降级为示例',()=>{
  for (const c of [undefined,{}, {mode:'invalid'}, {mode:'http',apiBase:'file:///data'}, {mode:'http',fieldRoutes:{'unknown':'/v1'}}])assert.throws(()=>createSource(c))
  assert.equal(createSource({mode:'mock'}).mode,'mock')
  assert.equal(createSource({mode:'http'}).mode,'http')
})
test('09 取消中的请求不可更新快照',async()=>{
  const request=new AbortController()
  request.abort()
  const source=createSource({mode:'mock'})
  await assert.rejects(source.board('solid',defaults,request.signal),{name:'AbortError'})
  await assert.rejects(source.catalog(request.signal),{name:'AbortError'})
})
test('10 坐标范围、数据缺口、标签间距及工段名称',()=>{
  assert.deepEqual(segments([null,1,2,3,null,null,5,null,0]),[[1,2,3],[6],[8]])
  assert.deepEqual(evenlySpaced(30,5),[0,7,15,22,29])
  assert.deepEqual(evenlySpaced(1,8),[0])
  assert.equal(parts('包装开停机排料').join(''),'包装开停机排料')
  for(const upper of [0,.00001,.11,1,2.89,300,319.5,9176.6,100000000]){
    const {values,min,max}=range(0,upper)
    assert.ok(max>=upper&&min<=0&&max>min)
    assert.equal(values.at(-1),max)
    assert.ok(values.every(Number.isFinite))
  }
})
test('11 单模块分流、请求去重和跨快照隔离',async(t)=>{
  const oldLocation=globalThis.location
  globalThis.location=new URL('https://test.invalid/')
  t.after(()=>{if(oldLocation)globalThis.location=oldLocation;else delete globalThis.location})
  const server=structuredClone(sampleBoard('line',defaults))
  const copy=structuredClone(server)
  copy.data.totalWaste={value:0,unit:'kg'}
  copy.data.potatoStarchSharePct={value:0}
  const calls=[]
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input)
    calls.push(url)
    return Response.json(url.pathname==='/kpis'?copy:server)
  })
  const source=createSource({mode:'http',fieldRoutes:{'line.totalWaste':'/kpis','line.potatoStarchSharePct':'/kpis'}})
  const request=new AbortController()
  const data=await source.board('line',{...defaults,inspection:'sampling'},request.signal)
  assert.equal(calls.length,2)
  assert.equal(calls[0].searchParams.get('inspection'),'sampling')
  assert.equal(data.values.totalWaste.value,0)
  assert.equal(data.values.potatoStarchSharePct.value,0)
  copy.snapshotId='wrong-batch'
  const changed=await source.board('line',defaults,request.signal)
  assert.equal(changed.values.totalWaste,null)
  assert.equal(changed.issues.totalWaste,'数据批次不一致')
  assert.ok(changed.values.chipByProcess.length>0)
})
test('12 丢失百分比或无效合计不擅自归一化',()=>{
  const d=structuredClone(sampleBoard('line',defaults))
  d.data.chipVsOtherSolid[0].sharePct=60
  d.data.chipByInspection[0].sharePct=null
  d.data.otherLossBreakdown=null
  const {issues,values}=decode('line',d)
  assert.equal(issues.chipVsOtherSolid,'数据格式异常')
  assert.equal(values.chipByInspection[0].sharePct,null)
  assert.equal(values.otherLossBreakdown,null)
})
test('13 瀑布图整组空值和单班错误分别处理',()=>{
  const packet=structuredClone(sampleBoard('scrap',defaults))
  packet.data.waterfalls.甲班.totalPct='2.89%'
  const view=decode('scrap',packet)
  assert.deepEqual(Object.keys(view.issues),['waterfalls.甲班'])
  assert.equal(view.values['waterfalls.乙班'].totalPct,2.56)
  packet.data.waterfalls=null
  const empty=decode('scrap',packet)
  assert.deepEqual(empty.issues,{})
  assert.ok(groups.every(g=>empty.values['waterfalls.'+g]===null))
})
test('14 筛选 ID 含中文、括号和分隔符可安全往返',()=>{
  const filter={...defaults,inspection:'包装&纸箱（1）+PAE #2'}
  assert.deepEqual(parseRoute(routeFor('line',filter)).filter,filter)
})
test('15 年、月和日筛选在自然年边界前后保持连续 30 天',()=>{
  for(const period of ['2024','2025-01','2024-02-29','2026-03-01','2025-12-31']){
    const raw=sampleBoard('line',{...defaults,period})
    const labels=raw.data.chipLast30Days.labels
    assert.equal(labels.length,30)
    assert(labels.every((label,i)=>!i||Date.parse(label)-Date.parse(labels[i-1])===86400000))
    assert.ok(labels.at(-1).startsWith(period))
  }
})
test('16 没有生产服务也不能用演示数回填正式接口空字段',()=>{
  const packet=structuredClone(sampleBoard('line',defaults))
  packet.data={totalWaste:null,chipByProcess:[]}
  const {issues,values}=decode('line',packet)
  assert.equal(values.totalWaste,null)
  assert.deepEqual(values.chipByProcess,[])
  assert.equal(Object.keys(issues).length,9)
  assert.equal(values.chipLast30Days,null)
})
test('17 区分 401/403/SSO 跳转并安全透传请求编号',async(t)=>{
  const oldLocation=globalThis.location
  globalThis.location=new URL('https://test.invalid/')
  t.after(()=>{if(oldLocation)globalThis.location=oldLocation;else delete globalThis.location})
  let reply=()=>new Response(null,{status:401,headers:{'x-request-id':'req-001<script>'}})
  t.mock.method(globalThis,'fetch',async()=>reply())
  const source=createSource({mode:'http'})
  const signal=new AbortController().signal
  await assert.rejects(source.catalog(signal),/登录已过期或未登录，请重新登录后重试（编号：req-001script）/)
  reply=()=>new Response(null,{status:403,headers:{'x-trace-id':'trace-403'}})
  await assert.rejects(source.catalog(signal),/无权访问该数据，请联系管理员（编号：trace-403）/)
  reply=()=>new Response(null,{status:302,headers:{location:'https://sso.invalid/login'}})
  await assert.rejects(source.catalog(signal),/会话已过期或接口发生跳转，请刷新重新登录/)
  reply=()=>new Response(null,{status:503,headers:{'x-correlation-id':'corr-503'}})
  await assert.rejects(source.catalog(signal),/接口请求失败（503）（编号：corr-503）/)
})
test('18 分层配置优先级（runtime > env > defaults）与非法运行时配置严格透传',()=>{
  assert.deepEqual(resolveAppConfig(undefined,{}),{mode:'mock'})
  assert.deepEqual(
    resolveAppConfig(undefined,{VITE_DATA_MODE:'http',VITE_API_BASE:'/proxy/api',VITE_API_TIMEOUT_MS:'8000'}),
    {mode:'http',apiBase:'/proxy/api',timeoutMs:8000}
  )
  const runtime={mode:'http',apiBase:'/prod/v1',timeoutMs:15000}
  assert.equal(resolveAppConfig(runtime,{VITE_DATA_MODE:'mock',VITE_API_BASE:'/env/v1'}),runtime)
  const badRuntime={mode:'broken'}
  assert.equal(resolveAppConfig(badRuntime,{VITE_DATA_MODE:'mock'}),badRuntime)
  assert.throws(()=>createSource(resolveAppConfig(badRuntime,{VITE_DATA_MODE:'mock'})))
})
test('19 数据源懒加载 mock、http 隔离及预留扩展适配器注册表',async()=>{
  const kinds=ADAPTER_REGISTRY.map(item=>item.kind)
  assert.deepEqual(kinds,['mock','http','database','excel','mes'])
  assert.deepEqual(ADAPTER_REGISTRY.filter(item=>item.status==='active').map(item=>item.kind),['mock','http'])
  const packet=sampleBoard('solid',defaults)
  const decoded=decodeEnvelopeToSnapshot('solid',packet)
  assert.deepEqual(decoded.issues,{})
  assert.equal(decoded.values.monthlyWeight.weightKg,9176.6)
  const mock=createSource({mode:'mock'})
  const snap=await mock.board('solid',defaults,new AbortController().signal)
  assert.equal(snap.values.categoryCount,12)
  assert.equal(snap.values.wasteLast30Days.labels[0],'2026-11-16')
})
test('20 3D 数字孪生纯模型 buildTwinModel 与固废账本口径闭合',()=>{
  const {values}=decode('solid',sampleBoard('solid',defaults))
  const model=buildTwinModel(values)
  assert.equal(model.hasTotal,true)
  assert.equal(model.total,9176.6)
  assert.equal(model.paidKg,4666.6)
  assert.equal(model.recKg,4510.0)
  assert.equal(model.cats.length,12)
  assert.equal(model.depts.length,4)
  assert.equal(Math.round(model.depts.reduce((s,d)=>s+d.weightKg,0)*10),91766)
  assert.equal(model.chips?.id,'chips')
  assert.ok(model.chipsPaidShare>80&&model.chipsPaidShare<85)
  assert.equal(model.dailyValues.length,30)
  assert.ok(model.avg7d>0)
})
