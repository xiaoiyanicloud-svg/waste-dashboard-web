export const rounded=(v:number)=>Math.round(v*1e8)/1e8
export function range(bottom:number, top:number, intervals=5) {
  if(top<=bottom)top=bottom+1
  const value=(top-bottom)/intervals
  const base=10**Math.floor(Math.log10(Math.max(value,1e-6)))
  const factor=[1,1.5,2,2.5,3,4,5,6,7.5,10].find(n=>n*base>=value-1e-12) ?? 10
  const step=factor*base
  const min=rounded(Math.floor(bottom/step)*step)
  const max=rounded(Math.ceil(top/step)*step)
  const values=Array.from({length:Math.min(12,Math.round((max-min)/step)+1)},(_,i)=>rounded(min+i*step))
  return {min,max,values}
}
export function evenlySpaced(count:number,limit:number) {
  const size=Math.min(count,limit)
  return Array.from({length:size},(_,i)=>size===1?0:Math.round(i*(count-1)/(size-1)))
}
export function segments(values:Array<number|null>) {
  const list:number[][]=[]
  let current:number[]=[]
  values.forEach((v,i)=>{
    if(v===null){current=[];return}
    if(!current.length)list.push(current)
    current.push(i)
  })
  return list
}
export function parts(label:string) {
  if(label==='包装开停机排料')return ['包装','开停机','排料']
  if(label==='Scrap'||label.length<=3)return [label]
  const chars=Array.from(label)
  const size=Math.max(2, Math.ceil(chars.length/3))
  return Array.from({length:Math.ceil(chars.length/size)},(_,i)=>chars.slice(i*size,i*size+size).join(''))
}
