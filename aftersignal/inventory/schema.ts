import settings from './balance.json' with {type:'json'}
import type data from '../data.json'

/** These are content constraints, independent of the language of the catalogue. */
export function validate(dataFile:typeof data){
 const positive=(n:number)=>Number.isSafeInteger(n)&&n>0
 const unique=(values:string[])=>new Set(values).size===values.length&&values.every(Boolean)
 const require=(ok:boolean,id:string)=>{if(!ok)throw Error('Ошибка данных · '+id)}
 const {units,catalog,catalogGroups,items,sites,loot,secureLocker:secure,power}=dataFile
 require(dataFile.schema===1&&units.massG==='g'&&units.volumeMl==='ml'&&units.durationMs==='real ms'&&units.coldHours==='game h','schema')
 require(unique(catalog.map(v=>v.id))&&catalog.length>=382&&unique(catalogGroups.map(v=>v.tag)),'catalog')
 const index=new Map(catalog.map(d=>[d.id,d]))
 let count=0
 for(const {tag,source,purpose} of catalogGroups){
  const defs=catalog.filter(d=>d.tag===tag)
  const rows=settings[tag as keyof typeof settings] as (number|string)[][]
  require(!!source&&!!purpose&&Array.isArray(rows)&&rows.length===defs.length&&defs.length>0,tag)
  for(const [i,d] of defs.entries()){
   const [mass,volume,length,verb,value]=rows[i] as [number,number,number,string,number]
   require(d.id===tag+'_'+String(i+1).padStart(2,'0')&&!!d.name&&!!verb&&[mass,volume,length,value].every(positive),d.id)
   count++
  }
 }
 require(count===index.size&&items.length>=40&&unique(items.map(d=>d.id)),'items')
 for(const d of items){
  const def=index.get(d.id)
  require(!!def&&def.name===d.name&&[d.massG,d.volumeMl].every(positive),d.id)
  const row=(settings[def!.tag as keyof typeof settings] as (string|number)[][])[Number(d.id.slice(-2))-1]
  require(d.massG===row[0]&&d.volumeMl===row[1]&&d.action===row[3],d.id+' · баланс')
  for(const n of Object.values(d))if(typeof n==='number')require(n>0&&Number.isFinite(n),d.id)
  for(const ref of d.accepts??[])require(index.has(ref)&&ref!==d.id,d.id+' → '+ref)
 }
 require(sites.map(s=>s.id).join(',')==='laundry,van,garage,police,hospital','sites')
 for(const s of sites){
  require(Number.isFinite(s.xM)&&Number.isFinite(s.yM),s.id)
  for(const g of s.guaranteed)require(index.has(g.def)&&positive(g.count),s.id+' → '+g.def)
 }
 require(unique(loot.map(l=>l.id))&&loot.length>=5,'loot')
 for(const table of loot){
  const [a,b]=table.draws
  require(positive(a)&&positive(b)&&a<=b&&table.nonEmpty>=0&&table.nonEmpty<=1,table.id)
  let sum=0
  for(const [id,n] of Object.entries(table.weights)){
   require(index.has(id)&&positive(n),table.id+' → '+id)
   sum+=n
  }
  require(sum===100,table.id+' · веса')
 }
 require(index.has(secure.duplicateReplacement)&&positive(secure.firstWeaponLimit)&&
  [secure.fullStationProbability,secure.smallStationProbability,power.efficiency,power.fridgeDuty].every(n=>n>0&&n<=1)&&
  [power.fridgeW,power.radioW,...power.lampsW].every(positive),'secureLocker, power')
}
