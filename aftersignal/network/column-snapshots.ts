/** Exact optional hot-number column snapshots. Public values only; no
 * precision loss, recipients, cadence, commands, visibility or persistence
 * are changed. Ordinary RFC6902 handles every other field as before. */
import {roomSnapshots,snapshotReader} from './snapshots.ts'
import {encodeColumnXor,decodeColumnXor} from './column-xor.ts'
type JsonObject=Record<string,any>
type Value=number|null // null is an ABSENT optional field, never an actual null
type Column=Value[]
type Shape={lengths:number[],keys:(string[]|undefined)[]}
type Vectors={columns:Column[],shape:Shape}
type PatchColumn=[number,0,Column]|[number,1,(number|null)[]]
type Spec={key:string,nested?:string,required?:boolean}
const has=(x:object,k:string)=>Object.hasOwn(x,k)
const object=(o:unknown):o is JsonObject=>!!o&&typeof o==='object'&&!Array.isArray(o)
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
function spec(path:string,required=false):Spec{const i=path.indexOf('.');return i<0?{key:path,required}:{nested:path.slice(0,i),key:path.slice(i+1),required}}
const groups=[
 {name:'players',identity:'',fields:['x','y','hp','water','food','energy','alertness','panic','morale','cleanliness','rest','weaponSpread','motion.yaw','motion.pace','motion.distance','motion.step','motion.crouch','vital.waterCost','vital.wet','vital.cold','vital.heat','vital.lastSample'].map((p,i)=>spec(p,i<2))},
 {name:'mobs',identity:'uid',fields:['x','y','hp','cool','strike.x','strike.y'].map((p,i)=>spec(p,i<2))},
 {name:'roadVehicles',identity:'id',fields:['x','y','yaw','speed','fuelMl'].map((p,i)=>spec(p,i<2))}
] as const
const nestedGroups=groups.map(g=>[...new Set(g.fields.flatMap(f=>f.nested?[f.nested]:[]))])
const omitted=groups.map(g=>({outer:new Set(g.fields.filter(f=>!f.nested).map(f=>f.key)),nested:new Map(nestedGroups[groups.indexOf(g)].map(key=>[key,new Set(g.fields.filter(f=>f.nested===key).map(f=>f.key))]))}))
const columnCount=groups.reduce((n,g)=>n+g.fields.length,0)
const maxValues=16_384,maxRows=1024,historyDepth=12
export function columnsRequested(query:URLSearchParams,enabled:boolean){
 return enabled&&query.get('snapshot')==='1'&&query.get('columns')==='1'&&query.get('pose')!=='1'&&query.get('flow')!=='1'&&query.get('aoi')!=='1'
}
export function columnsXorRequested(query:URLSearchParams,enabled:boolean){
 return enabled&&query.get('columnsXor')==='1'&&columnsRequested(query,true)
}
function identity(rows:JsonObject[],key:string){
 const ids:string[]=[],seen=new Set<string>()
 for(const row of rows){const id=row[key];if(typeof id!=='string'||!id||seen.has(id))return undefined;seen.add(id);ids.push(id)}
 return ids
}
function roster(source:JsonObject){
 if(!object(source.players)||!Array.isArray(source.mobs)||source.roadVehicles!==undefined&&!Array.isArray(source.roadVehicles))return
 const playerIds=Object.keys(source.players).sort(),players=playerIds.map(k=>source.players[k]),mobs=source.mobs as JsonObject[],road=(source.roadVehicles??[]) as JsonObject[]
 const rows=[players,mobs,road],lengths=rows.map(r=>r.length)
 if(lengths.some(n=>n>maxRows)||lengths.reduce((n,len,i)=>n+len*groups[i].fields.length,0)>maxValues||rows.some(r=>r.some(p=>!object(p))))return
 return {rows,playerIds,shape:{lengths,keys:[playerIds,identity(mobs,'uid'),identity(road,'id')]} as Shape}
}
function sameShape(a:Shape,b:Shape){
 return a.keys.every((ids,i)=>!!ids&&!!b.keys[i]&&ids.length===b.keys[i]!.length&&ids.every((id,j)=>id===b.keys[i]![j]))
}
/** Only the existing public projection is inspected. Copy outer records and
 * the affected nested objects exactly once; never modify live actor state. */
export function columnPrefix(source:JsonObject){
 const list=roster(source);if(!list)return
 const columns:Array<Column>=Array.from({length:columnCount},()=>[])
 const copied:JsonObject[][]=[];let start=0
 for(const [gi,g] of groups.entries()){
  const out:JsonObject[]=[];copied.push(out)
  for(const row of list.rows[gi]){
   const value:JsonObject={},omit=omitted[gi];out.push(value)
   // Build the ordinary remainder in original property order instead of
   // deleting many keys (which sends V8 copies to dictionary mode).
   for(const key of Object.keys(row)){
    if(key==='__proto__')return
    if(omit.outer.has(key))continue
    const nestedOmit=omit.nested.get(key),input=row[key]
    if(!nestedOmit||input===undefined){value[key]=input;continue}
    if(!object(input))return
    const nested:JsonObject={}
    for(const k of Object.keys(input)){if(k==='__proto__')return;if(!nestedOmit.has(k))nested[k]=input[k]}
    value[key]=nested
   }
   for(const [fi,field] of g.fields.entries()){
    const target=field.nested&&has(row,field.nested)?row[field.nested]:field.nested?undefined:row
    const raw=target&&has(target,field.key)?target[field.key]:undefined
    if(raw===undefined){if(field.required)return;columns[start+fi].push(null);continue}
    if(!finite(raw))return // explicit null, nonfinite, unexpected type: ordinary exact full
    columns[start+fi].push(raw===0?0:raw)
   }
  }
  start+=g.fields.length
 }
 // Preserve original roster property insertion order and optional road field.
 const players:JsonObject={...source.players}
 for(const [i,id] of list.playerIds.entries())players[id]=copied[0][i]
 const common=JSON.stringify({...source,players,mobs:copied[1],...(source.roadVehicles===undefined?{}:{roadVehicles:copied[2]})}).slice(0,-1)
 return {common,columns,shape:list.shape}
}
export function columnPatch(before:Vectors,after:Vectors):PatchColumn[]|undefined{
 if(!sameShape(before.shape,after.shape))return
 const result:PatchColumn[]=[]
 for(const [i,column] of after.columns.entries()){
  const old=before.columns[i]
  if(!old||old.length!==column.length)return
  const sparse:(number|null)[]=[]
  for(let j=0;j<column.length;j++)if(column[j]!==old[j])sparse.push(j,column[j])
  if(sparse.length)result.push(sparse.length<column.length?[i,1,sparse]:[i,0,column])
 }
 return result
}
const fullSuffix=(v:Vectors)=>',"columnsV1":1,"columnFull":'+JSON.stringify(v.columns)
const patchSuffix=(p:PatchColumn[])=>',"columnsV1":1,"columnDelta":'+JSON.stringify(p)
/** Reuse the native exact common history; independent column history is only
 * bounded immutable scalar arrays and row identities. Native alternate base
 * cap stays in effect, and column serialization is shared per exact base. */
export function columnSnapshots(){
 const snapshots=roomSnapshots(),history=new Map<number,Vectors>()
 let last=-1
 function capture(v:ReturnType<typeof columnPrefix>,tick:number,xorEnabled=false){
  if(!v){history.clear();snapshots.capture('',tick,false);last=-1;return}
  if(tick<=last)history.clear()
  last=tick
  const room=snapshots.capture(v.common,tick,true,false,false)!
  const vectors={columns:v.columns,shape:v.shape}
  history.set(tick,vectors)
  while(history.size>historyDepth)history.delete(history.keys().next().value!)
  const cache=new Map<number,string>()
  // Ordinary column clients retain original bytes. An XOR-only recipient
  // does not first stringify every decimal value merely to throw it away.
  // Shared exact operation array remains available if a normal peer asks.
  const xorParts=xorEnabled?new Map<number,{common:string,patch:PatchColumn[]|undefined,old:Vectors}>():undefined
  const xorCache=xorEnabled?new Map<number,string>():undefined
  let suffix:string|undefined
  const full=()=>suffix??=fullSuffix(vectors)
  const prefixFor=(base:number|undefined,wantsXor=false)=>{
   if(base===undefined)return room.full+full()
   if(wantsXor){const cached=xorCache?.get(base);if(cached!==undefined)return cached}
   let result=cache.get(base)
   if(result!==undefined&&(!wantsXor||!xorCache))return result
   let parts=xorParts?.get(base)
   if(!parts){
    const common=room.compactFor(base),old=history.get(base)
    if(!common||!old)return room.full+full()
    const patch=columnPatch(old,vectors)
    parts={common,patch,old};xorParts?.set(base,parts)
   }
   if(wantsXor&&xorCache&&parts.patch){
    // A few scalars cannot amortize the explicit metadata/base64 framing.
    // Large exact temporal patches are the measured workload. Avoid the
    // extra old decimal stringify in XOR-only rooms; no semantic change.
    const values=parts.patch.reduce((n,[,mode,values])=>n+(mode===0?values.length:values.length/2),0)
    if(values>=12){
     const encoded=encodeColumnXor(parts.patch,parts.old.columns)
     if(encoded){const candidate=parts.common+',"columnsV1":1,"columnXorV1":1,"columnXor":'+JSON.stringify(encoded);xorCache.set(base,candidate);return candidate}
    }
   }
   if(result===undefined){result=parts.common+(parts.patch===undefined?full():patchSuffix(parts.patch));cache.set(base,result)}
   if(wantsXor&&xorCache)xorCache.set(base,result)
   return result
  }
  return {prefixFor,stats:room.stats}
 }
 return {capture}
}
function validateFull(candidate:unknown,shape:Shape):Column[]|undefined{
 if(!Array.isArray(candidate)||candidate.length!==columnCount)return
 let n=0
 const out:Column[]=[]
 for(const [gi,g] of groups.entries())for(const field of g.fields){
  const column=candidate[n++]
  if(!Array.isArray(column)||column.length!==shape.lengths[gi])return
  for(const v of column)if(!finite(v)&&(v!==null||field.required))return
  out.push(column.slice())
 }
 return out
}
function applyColumns(raw:unknown,before:Vectors,shape:Shape):Column[]|undefined{
 if(!sameShape(before.shape,shape)||!Array.isArray(raw)||raw.length>columnCount)return
 const columns=before.columns.slice();let prev=-1
 for(const entry of raw){
  if(!Array.isArray(entry)||entry.length!==3)return
  const [i,mode,values]=entry
  if(!Number.isSafeInteger(i)||i<=prev||i>=columnCount||!Array.isArray(values))return
  prev=i
  const old=columns[i],required=columnSpec[i].required
  if(mode===0){
   if(values.length!==old.length||values.some(v=>!finite(v)&&(v!==null||required)))return
   columns[i]=values.slice()
  }else if(mode===1){
   if(!values.length||values.length%2||values.length>2*old.length)return
   const next=old.slice();let last=-1
   for(let j=0;j<values.length;j+=2){
    const at=values[j],v=values[j+1]
    if(!Number.isSafeInteger(at)||at<=last||at>=old.length||!finite(v)&&(v!==null||required))return
    last=at;next[at]=v
   }
   columns[i]=next
  }else return
 }
 return columns
}
const columnSpec=groups.flatMap(g=>g.fields)
/** Apply only to the native reader's detached delta presentation. Full
 * incoming packet records/nested targets are copied before inserting values. */
function overlay(frame:JsonObject,list:NonNullable<ReturnType<typeof roster>>,columns:Column[],delta:boolean){
 let start=0
 if(!delta){frame.players={...frame.players};frame.mobs=frame.mobs.slice();if(frame.roadVehicles!==undefined)frame.roadVehicles=frame.roadVehicles.slice()}
 for(const [gi,g] of groups.entries()){
  for(const [i,row] of list.rows[gi].entries()){
   const p=delta?row:{...row}
   if(!delta){
    if(gi===0)frame.players[list.playerIds[i]]=p;else frame[g.name][i]=p
    for(const key of nestedGroups[gi])if(p[key]!==undefined){if(!object(p[key]))return false;p[key]={...p[key]}}
   }
   for(const [fi,field] of g.fields.entries()){
    const target=field.nested?p[field.nested]:p,val=columns[start+fi][i]
    if(target!==undefined&&!object(target)||target&&has(target,field.key))return false
    if(val!==null){if(!target)return false;target[field.key]=val}
   }
  }
  start+=g.fields.length
 }
 return true
}
export function columnSnapshotReader(requestRefresh:()=>void=()=>{},allowXor=false){
 let waiting=false,previous:(Vectors&{tick:number})|undefined,reader=snapshotReader(missing)
 function missing(){if(!waiting){waiting=true;requestRefresh()}return undefined}
 function invalidate(){reader=snapshotReader(missing);previous=undefined;return missing()}
 function read(raw:JsonObject){
  if(!object(raw))return invalidate()
  const marked=has(raw,'columnsV1'),delta=has(raw,'snapshotPatch'),hasFull=has(raw,'columnFull'),hasPatch=has(raw,'columnDelta'),hasXor=has(raw,'columnXor'),markedXor=has(raw,'columnXorV1')
  if(!marked){
   if(hasFull||hasPatch||hasXor||markedXor||previous&&raw.snapshotV1===1&&delta)return invalidate()
   const result=reader.read(raw)
   if(result){previous=undefined;waiting=false}
   return result
  }
  if(raw.columnsV1!==1||raw.snapshotV1!==1||Number(hasFull)+Number(hasPatch)+Number(hasXor)!==1||!delta&&!hasFull||delta&&!previous||
     hasXor!==markedXor||hasXor&&(!allowXor||raw.columnXorV1!==1))return invalidate()
  const {columnsV1,columnFull,columnDelta,columnXor,columnXorV1,...base}=raw,frame=reader.read(base)
  if(!frame)return
  if(has(frame,'columnsV1')||has(frame,'columnFull')||has(frame,'columnDelta')||has(frame,'columnXor')||has(frame,'columnXorV1'))return invalidate()
  const list=roster(frame);if(!list)return invalidate()
  const patch=hasXor&&previous?decodeColumnXor(columnXor,previous.columns):columnDelta
  const columns=hasFull?validateFull(columnFull,list.shape):previous&&raw.snapshotBase===previous.tick?applyColumns(patch,previous,list.shape):undefined
  if(!columns||!overlay(frame,list,columns,delta))return invalidate()
  previous={columns,shape:list.shape,tick:frame.t};waiting=false;return frame
 }
 return {read}
}
