// Fully reconciled demonstration dataset for the PepsiCo Cyber Smart Dashboard.
// Every metric across Solid, Line, and Scrap views reconciles to the same 30-day ledger
// (2026-11-16 ~ 2026-12-15, MTD 2026-12-01 ~ 2026-12-15). Synthetic figures only.
import type { Catalog, Envelope, Filter, Matrix, Page, Waterfall } from '../types/waste.ts'
import { groups, shifts, setValue } from '../services/contract.ts'
import { dayCount } from '../utils/route.ts'

const inspections = [
  ['film', '包装薄膜'], ['carton', '包装&塑料纸箱箱'], ['package','包装机浪费(皮包)'],
  ['sampling','包装取样浪费'], ['rope','2#绳带浪费'], ['pae','PAE取样']
] as const
const inspectionShares = [25.6, 22.63, 17.76, 12.08, 11.88, 10.05] as const
export const sampleCatalog:Catalog = {
  years:[2026,2025,2024],
  inspections:inspections.map(([id,label])=>({ id,label }))
}

const round=(value:number,digits=2)=>Number(value.toFixed(digits))
function normalizeSum(profile:readonly number[], target:number, digits=1) {
  const sum=profile.reduce((s,v)=>s+v,0)
  const scaled=profile.map(v=>round(v*target/sum,digits))
  const residual=round(target-scaled.reduce((s,v)=>s+v,0),digits)
  const maxIdx=scaled.reduce((best,v,i)=>v>scaled[best]?i:best,0)
  scaled[maxIdx]=round(scaled[maxIdx]+residual,digits)
  return scaled
}
function allocateByWeights(total:number, weights:readonly number[], digits=1) {
  const sum=weights.reduce((s,v)=>s+v,0)
  const values=weights.map(w=>round(total*w/sum,digits))
  const residual=round(total-values.reduce((s,v)=>s+v,0),digits)
  const maxIdx=weights.reduce((best,w,i)=>w>weights[best]?i:best,0)
  values[maxIdx]=round(values[maxIdx]+residual,digits)
  return values
}
const matrix=(labels:string[],names:readonly string[],rows:number[][],unit=''):Matrix=>({
  labels, unit, series:names.map((label,i)=>({ id:label, label, values:rows[i] }))
})
function dates(period:string,count:number,stepDays=1) {
  const [year=2026,month=12,day] = period ? period.split('-').map(Number) : []
  const last = day ?? (period ? dayCount(year,month) : 15)
  return Array.from({length:count},(_,i)=>new Date(Date.UTC(year,month-1,last-(count-1-i)*stepDays))
    .toISOString().slice(0,10))
}

// ---------------------------------------------------------------------------
// 1. Solid Waste Ledger (Whole Plant, 30 days: 2026-11-16 ~ 2026-12-15)
// ---------------------------------------------------------------------------
const departments=['生产一车间','生产二车间','包装车间','仓储物流'] as const
type CatDef={
  id:string,label:string,weightKg:number,treatment:'paid'|'recovery',deptWeights:readonly number[]
}
const catalogDefs:CatDef[]=[
  {id:'chips',  label:'废薯片',     weightKg:3825.2, treatment:'paid',     deptWeights:[39,32,27,2]},
  {id:'paper',  label:'废纸箱纸板', weightKg:1054.3, treatment:'recovery', deptWeights:[10,9,38,43]},
  {id:'bags',   label:'薯片袋',     weightKg:795.8,  treatment:'recovery', deptWeights:[10,8,76,6]},
  {id:'oil',    label:'废油',       weightKg:645.3,  treatment:'recovery', deptWeights:[54,44,2,0]},
  {id:'woven',  label:'废编织袋',   weightKg:536.3,  treatment:'recovery', deptWeights:[28,22,16,34]},
  {id:'powder', label:'粉料',       weightKg:479.9,  treatment:'paid',     deptWeights:[52,42,6,0]},
  {id:'plastic',label:'塑料',       weightKg:419.7,  treatment:'recovery', deptWeights:[18,15,42,25]},
  {id:'starch', label:'废淀粉',     weightKg:361.5,  treatment:'paid',     deptWeights:[55,45,0,0]},
  {id:'film',   label:'塑料膜',     weightKg:335.6,  treatment:'recovery', deptWeights:[6,5,71,18]},
  {id:'core',   label:'废卷芯',     weightKg:273.9,  treatment:'recovery', deptWeights:[4,4,80,12]},
  {id:'tube',   label:'提线纸筒',   weightKg:235.8,  treatment:'recovery', deptWeights:[8,7,75,10]},
  {id:'wood',   label:'废木料',     weightKg:213.3,  treatment:'recovery', deptWeights:[8,6,12,74]}
]
const totalSolidKg=round(catalogDefs.reduce((s,c)=>s+c.weightKg,0),1) // 9176.6
const paidDefs=catalogDefs.filter(c=>c.treatment==='paid')
const recoveryDefs=catalogDefs.filter(c=>c.treatment==='recovery')
const paidKg=round(paidDefs.reduce((s,c)=>s+c.weightKg,0),1)         // 4666.6
const recoveryKg=round(recoveryDefs.reduce((s,c)=>s+c.weightKg,0),1) // 4510.0
const paidSharePct=round(paidKg/totalSolidKg*100,1)                  // 50.9
const recoverySharePct=round(100-paidSharePct,1)                     // 49.1

const deptSeries=catalogDefs.map(cat=>({
  id:cat.id,label:cat.label,treatment:cat.treatment,
  values:allocateByWeights(cat.weightKg,cat.deptWeights,1)
}))
const solidStackOrder=[4,7,9,11,0,3,1,5,10,2,6,8]
const solidProfileRaw=[292.6,312.67,322,286.53,299.6,298.67,293.07,308,305.67,327.6,286.07,295.4,304.73,303.8,290.27,336,315.47,316.4,306.6,311.73,306.6,320.13,310.8,296.8,304.27,312.2,315.47,322,313.6,304.27]
const waste30Values=normalizeSum(solidProfileRaw,totalSolidKg,1)
const mtdTotalKg=round(waste30Values.slice(15).reduce((s,v)=>s+v,0),1) // 2026-12-01 ~ 12-15
const mtdRatio=mtdTotalKg/totalSolidKg
const mtdPaidTarget=round(paidKg*mtdRatio,1)
const mtdRecoveryTarget=round(mtdTotalKg-mtdPaidTarget,1)

const mtdDepts=['部门1','部门2','部门3','部门4'] as const

// MTD disposal & recovery retain the original PPTX labels (部门1–部门4 and series names),
// while using distinct realistic kg distributions reconciled to the last 15 days of wasteLast30Days.
const mtdPaidRaw=[
  [360,210,295,415], // 废土豆
  [185,290,145,220], // 皮渣
  [130,155,190,260]  // 废淀粉
]
const mtdPaidFlat=normalizeSum(mtdPaidRaw.flat(),mtdPaidTarget,1)
const mtdPaidRows=[0,1,2].map(i=>mtdPaidFlat.slice(i*4,i*4+4))

const mtdRecRaw=[
  [280,195,245,355], // 废薯片
  [165,245,140,210], // 塑料
  [135,175,230,360]  // 废纸箱
]
const mtdRecFlat=normalizeSum(mtdRecRaw.flat(),mtdRecoveryTarget,1)
const mtdRecRows=[0,1,2].map(i=>mtdRecFlat.slice(i*4,i*4+4))

// Exact TOP3 derived directly from categoryRanking & deptCategoryStacks (kg -> t)
const top3Rows=catalogDefs.slice(0,3).map(cat=>{
  const vals=deptSeries.find(s=>s.id===cat.id)!.values
  const prodKg=vals[0]+vals[1]+vals[2]
  const whKg=vals[3]
  return {
    id:cat.id,label:cat.label,
    productionT:round(prodKg/1000,2),
    warehouseT:whKg>0?round(whKg/1000,2):null
  }
})

const solid = {
  monthlyWeight:{weightKg:totalSolidKg,momPct:4.6},
  categoryCount:catalogDefs.length,
  paidDisposal:{weightKg:paidKg,sharePct:paidSharePct},
  resaleRecovery:{weightKg:recoveryKg,sharePct:recoverySharePct},
  disposalMtdByDept:matrix([...mtdDepts],['废土豆','皮渣','废淀粉'],mtdPaidRows,'kg'),
  recoveryMtdByDept:matrix([...mtdDepts],['废薯片','塑料','废纸箱'],mtdRecRows,'kg'),
  top3:{
    productionPeriod:'11/16 – 12/15',warehousePeriod:'11/16 – 12/15',
    rows:top3Rows
  },
  deptCategoryStacks:{
    labels:[...departments],unit:'kg',
    series:solidStackOrder.map(i=>({id:deptSeries[i].id,label:deptSeries[i].label,values:deptSeries[i].values}))
  },
  categoryRanking:catalogDefs.map(({id,label,weightKg,treatment})=>({id,label,weightKg,treatment})),
  wasteLast30Days:matrix(dates('',30),['废料总重量'],[waste30Values],'kg')
}

// ---------------------------------------------------------------------------
// 2. Line-Level Reconciliation (PCS0 + STAX-1 === Whole Plant 9,176.6 kg)
// ---------------------------------------------------------------------------
const baseOtherBuckets:[string,string,number][]=[
  ['packaging', '包材与纸箱', round(1054.3+795.8+335.6,1)],  // 2185.7
  ['woven_pls', '编织/塑料',  round(536.3+419.7,1)],         // 956.0
  ['starch',    '粉料/淀粉',  round(479.9+361.5,1)],         // 841.4
  ['core_wood', '卷芯/木料',  round(273.9+235.8+213.3,1)],   // 723.0
  ['oil',       '废油损耗',   645.3]                         // 645.3
]
const baseOtherShares=allocateByWeights(100,baseOtherBuckets.map(b=>b[2]),2)
const lineSpecs={
  PCS0:{
    chipsKg:2218.6,otherKg:3098.4, // total 5317.0 (57.94% of plant)
    processRatios:[8.2,14.5,24.3,53.0],
    shiftWeights:[37.5,29.17,33.33],
    scrapDelta:0,paeDelta:0,owDelta:0
  },
  'STAX-1':{
    chipsKg:1606.6,otherKg:2253.0, // total 3859.6 (42.06% of plant)
    processRatios:[9.4,15.2,23.8,51.6],
    shiftWeights:[35.8,31.2,33.0],
    scrapDelta:-0.16,paeDelta:-2.1,owDelta:-0.06
  }
} as const
const chipProfileRaw=[130.47,134.47,137.8,130.47,130.03,126.04,133.58,132.03,129.36,129.14,132.69,132.25,131.14,128.48,130.25,132.69,129.81,134.02,127.81,128.92,137.57,129.36,131.14,131.14,127.14,130.47,131.14,132.69,137.8,126.04]
const trendWave=[
  [0.95,1.03,0.98,1.06,1.01,0.97],
  [0.98,0.94,1.05,1.02,0.99,1.02],
  [1.04,0.96,0.92,1.07,1.03,0.98]
]

function periodScale(period:string) {
  return period ? 0.93+(Number(period.replaceAll('-',''))%15)*0.01 : 1
}
function shiftWeightsFor(f:Filter):readonly [number,number,number] {
  const base=lineSpecs[f.line].shiftWeights
  if(!f.period) return base
  const d=((Number(f.period.replaceAll('-',''))%7)-3)*0.35
  const a=round(base[0]+d,2), b=round(base[1]-d*0.55,2)
  return [a,b,round(100-a-b,2)]
}
function line(f:Filter){
  const spec=lineSpecs[f.line]
  const weights=shiftWeightsFor(f)
  const pScale=periodScale(f.period)
  const sIdx=f.shift?shifts.indexOf(f.shift):-1
  const sScale=sIdx>=0?weights[sIdx]/100:1
  const iIdx=f.inspection?inspections.findIndex(row=>row[0]===f.inspection):-1
  const iScale=iIdx>=0?inspectionShares[iIdx]/100:1

  const chipsKg=round(spec.chipsKg*pScale*sScale*iScale,1)
  const otherKg=round(spec.otherKg*pScale*sScale*(iIdx>=0?Math.max(0.18,iScale):1),1)
  const totalKg=round(chipsKg+otherKg,1)
  const chipShare=totalKg>0?round(chipsKg/totalKg*100,2):0
  const otherShare=totalKg>0?round(100-chipShare,2):0

  const chipByInspection=sampleCatalog.inspections
    .filter(o=>!f.inspection||o.id===f.inspection)
    .map((row,i)=>({...row,sharePct:f.inspection?100:inspectionShares[i]}))

  const processValues=allocateByWeights(chipsKg,spec.processRatios,1)
  const chipByProcess=['油炸前','包料','味料后','包装'].map((label,i)=>({
    id:label,label,weightKg:processValues[i]
  }))
  const beforePct=chipsKg>0?round((processValues[0]+processValues[1])/chipsKg*100,2):0
  const afterPct=chipsKg>0?round(100-beforePct,2):0

  // Gentle deterministic variation on Other loss rollup (exact 100.00% sum)
  const jitter=f.period?((Number(f.period.replaceAll('-',''))%5)-2)*0.4:0
  const lineAdj=f.line==='PCS0'?0:-0.8
  const rawShares=baseOtherShares.map((v,i)=>Math.max(4,v+(i===0?lineAdj+jitter:i===1?-lineAdj*0.5:i===2?-jitter*0.4:i===3?lineAdj*0.3:-jitter*0.2)))
  const normOther=allocateByWeights(100,rawShares,2)
  const otherLossBreakdown=baseOtherBuckets.map(([id,label],i)=>({id,label,sharePct:normOther[i]}))
  const starchSharePct=round(otherLossBreakdown[2].sharePct*otherShare/100,2)

  // Real 6-point time trend (kg/day), consistent with 30-day totals / 30
  const trendDates=dates(f.period,6,5)
  const packDaily=otherKg*(otherLossBreakdown[0].sharePct/100)/30
  const starchDaily=otherKg*(otherLossBreakdown[2].sharePct/100)/30
  const chipDaily=chipsKg/30
  const wasteTrends=matrix(trendDates,['废薯片','包装损耗','粉料与淀粉'],[
    trendWave[0].map(k=>round(chipDaily*k,1)),
    trendWave[1].map(k=>round(packDaily*k,1)),
    trendWave[2].map(k=>round(starchDaily*k,1))
  ],'kg')

  return {
    totalWaste:{value:totalKg,unit:'kg',definition:'产线30天总浪费（PCS0 + STAX-1 = 全厂 9,176.6 kg）'},
    potatoStarchSharePct:{value:starchSharePct,definition:'粉料与废淀粉占该产线总浪费比例（与 Other loss 联动）'},
    beforeFryerSharePct:{value:beforePct,definition:'油炸前 + 包料占该产线废薯片比例'},
    afterSsnSharePct:{value:afterPct,definition:'味料后 + 包装占该产线废薯片比例（与 Before Fryer 合计 100%）'},
    otherLossSharePct:{value:otherShare,definition:'除废薯片外的其他固废占比（与右侧环形图严格一致）'},
    chipByInspection,
    chipByProcess,
    wasteTrends,
    otherLossBreakdown,
    chipVsOtherSolid:[
      {id:'chips',label:'废薯片',sharePct:chipShare},
      {id:'other',label:'其他固废',sharePct:otherShare}
    ],
    chipLast30Days:matrix(dates(f.period,30),['废薯片'],[normalizeSum(chipProfileRaw,chipsKg,1)],'kg')
  }
}

// ---------------------------------------------------------------------------
// 3. Scrap Breakdown (Exact step sums & shift-weighted ALL waterfall)
// ---------------------------------------------------------------------------
const stepLabels=['油炸碎屑','挑片浪费','取样检测','废包','包装开停机排料'] as const
const baseShiftSteps:Record<typeof shifts[number],readonly number[]>={
  甲班:[0.12,2.31,0.11,0.32,0.03], // sum = 2.89%
  乙班:[0.12,2.20,0.06,0.16,0.02], // sum = 2.56%
  丙班:[0.13,1.99,0.16,0.53,0.03]  // sum = 2.84%
}
function buildShiftWaterfall(shift:typeof shifts[number], delta:number):Waterfall {
  const adjusted=baseShiftSteps[shift].map((v,i)=>
    round(Math.max(0.01,v+(i===1?delta*0.75:i===3?delta*0.25:0)),2)
  )
  return {
    steps:stepLabels.map((label,i)=>({id:label,label,sharePct:adjusted[i]})),
    totalPct:round(adjusted.reduce((s,v)=>s+v,0),2)
  }
}
function buildWeightedAll(perShift:Record<typeof shifts[number],Waterfall>, weights:readonly [number,number,number]):Waterfall {
  const blended=stepLabels.map((_,i)=>
    round(shifts.reduce((sum,sh,si)=>sum+(perShift[sh].steps[i].sharePct??0)*weights[si]/100,0),2)
  )
  const exactTotal=round(shifts.reduce((sum,sh,si)=>sum+(perShift[sh].totalPct??0)*weights[si]/100,0),2)
  const diff=round(exactTotal-blended.reduce((s,v)=>s+v,0),2)
  blended[1]=round(blended[1]+diff,2) // reconcile rounding residual on largest step (挑片浪费)
  return {
    steps:stepLabels.map((label,i)=>({id:label,label,sharePct:blended[i]})),
    totalPct:exactTotal
  }
}

const paeProfile=[27.02,28.63,28.43,36.21,25.44,28.41,39.42,29.19,30.88,29.37,34.84,30.95]
const owProfile =[0.74, 0.70, 0.66, 0.89, 0.63, 0.69, 1.03, 0.74, 0.82, 0.71, 0.88, 0.75]

function scrap(f:Filter) {
  const spec=lineSpecs[f.line]
  const weights=shiftWeightsFor(f)
  const pScale=periodScale(f.period)
  const totalDailyKg=(spec.chipsKg+spec.otherKg)*pScale/30
  const periodDelta=f.period?((Number(f.period.replaceAll('-',''))%5)-2)*0.03:0
  const scrapShift=spec.scrapDelta+periodDelta

  // Real 6-point daily shift waste trend (kg/day); sum of 3 shifts ≈ line daily total
  const trendDates=dates(f.period,6,5)
  const selectedShifts=shifts.filter(s=>!f.shift||s===f.shift)
  const shiftWasteTrend=matrix(trendDates,selectedShifts,
    selectedShifts.map(name=>{
      const si=shifts.indexOf(name)
      const baseDaily=totalDailyKg*weights[si]/100
      return trendWave[si].map(k=>round(baseDaily*k,1))
    }),'kg')

  // Aligned 12-day rolling window ending on asOf (2026-12-15) or selected period
  const pctDates=dates(f.period,12)
  const sIdx=f.shift?shifts.indexOf(f.shift):-1
  const paeAdj=spec.paeDelta+(sIdx>=0?[1.6,-1.9,0.5][sIdx]:0)+(f.period?((Number(f.period.replaceAll('-',''))%5)-2)*0.45:0)
  const owAdj=spec.owDelta+(sIdx>=0?[0.04,-0.05,0.02][sIdx]:0)+(f.period?((Number(f.period.replaceAll('-',''))%5)-2)*0.015:0)
  const paeTrend=matrix(pctDates,['PAE'],[paeProfile.map(v=>round(Math.max(15,Math.min(55,v+paeAdj)),2))],'%')
  const overweightTrend=matrix(pctDates,['超重'],[owProfile.map(v=>round(Math.max(0.35,Math.min(1.6,v+owAdj)),2))],'%')

  const perShift:Record<typeof shifts[number],Waterfall>={
    甲班:buildShiftWaterfall('甲班',scrapShift),
    乙班:buildShiftWaterfall('乙班',scrapShift),
    丙班:buildShiftWaterfall('丙班',scrapShift)
  }
  const allWaterfall=f.shift?perShift[f.shift]:buildWeightedAll(perShift,weights)
  const shiftShares=f.shift
    ? [{id:f.shift,label:f.shift,sharePct:100}]
    : shifts.map((label,i)=>({id:label,label,sharePct:weights[i]}))

  const result:Record<string,unknown>={
    shiftShares,
    shiftWasteTrend,
    paeTrend,
    overweightTrend
  }
  for (const group of groups){
    const visible=group==='ALL'||!f.shift||f.shift===group
    const data=group==='ALL'?allWaterfall:perShift[group]
    setValue(result,'waterfalls.'+group,visible?data:null)
  }
  return result
}

export function sampleBoard(page:Page,filter:Filter):Envelope {
  const data=page==='solid'?solid:page==='line'?line(filter):scrap(filter)
  return {snapshotId:'sample-v2-reconciled',asOf:'2026-12-15T16:00:00+08:00',data}
}
