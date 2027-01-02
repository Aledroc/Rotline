import type {World} from '../sim.ts'
import {isOpen,pointOf,type Plan,type Position,type Scene} from '../worldgen/scene.ts'
import {zoneContains} from './facade-aprons.ts'
import type {Interior,Partition,Zone} from './model.ts'

/** Same existing positive native observation policy, not a second sight
 * simulation. Already confirmed occupied zone, actual open/glass portal
 * visibility and existing genuinely connected open-plan rooms. */
export function observedRooms(w:World,f:Interior,current:Zone,visible:(to:Position,skip?:string)=>boolean){
 const shown=new Set([current.id])
 if(current.open&&!f.architecture)shown.add(f.zones[0].id)
 for(const e of f.walls){
  if(e.kind==='inside'||!isOpen(w,e)&&e.kind!=='glass')continue
  if(visible({...pointOf(e),level:f.level},e.id)){
   shown.add(e.room);if(f.architecture&&e.links)for(const id of e.links)shown.add(id);else shown.add(f.zones[0].id)
  }
 }
 if(f.architecture){let change=true;while(change){change=false;for(const link of f.openLinks??[]){if(shown.has(link.a)&&!shown.has(link.b)){shown.add(link.b);change=true}else if(shown.has(link.b)&&!shown.has(link.a)){shown.add(link.a);change=true}}}}
 return shown
}

export const roomMemoryKey='rotline:known-rooms:v1'
const maxRows=64,maxRooms=96,maxStorage=32768
type StoragePort=Pick<Storage,'getItem'|'setItem'>
type Row={scope:string,floor:string,stamp:string,tick:number,rooms:Set<string>,durable:boolean}
const rowKey=(scope:string,floor:string)=>scope+'\0'+floor
const validString=(v:unknown,n:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=n
const validTick=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0
const floorMeta=new WeakMap<Interior,{stamp:string,valid:Set<string>}>()
function meta(f:Interior,plan:Plan){
 let result=floorMeta.get(f);if(result)return result
 // Static fingerprint only; do not copy any geometry/contents into storage.
 // This is a local cache discriminator, not authentication.
 const s=JSON.stringify([plan.shape,f.id,f.level,f.attempt,f.architecture,f.frame,f.zones.map(z=>[z.id,z.bounds,z.regions,z.aprons]),f.walls.map(e=>[e.id,e.kind,e.local.a,e.local.b,e.links,e.room])])
 let a=2166136261,b=3335557771
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),2246822519)}
 result={stamp:(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0'),valid:new Set(f.zones.map(z=>z.id))};floorMeta.set(f,result);return result
}
function scopeFor(w:World,scene:Scene,id:string){
 const p=w.players[id],g=w.geo,h=scene.map.header
 const values=[id,p?.vital.life,w.region,g?.seed,g?.source,g?.version,h.source,h.date,h.version,scene.interiorVersion]
 const durable=validString(id,128)&&Number.isSafeInteger(p?.vital.life)&&Number(p?.vital.life)>0&&validString(w.region,128)&&validString(g?.seed,128)&&validString(g?.source,256)&&validTick(g?.version)&&validString(h.source,256)&&validString(h.date,128)&&validTick(h.version)&&validTick(scene.interiorVersion)
 const key=JSON.stringify(values)
 return {key,durable:durable&&key.length<=1024}
}
/** Local bounded static observations only. A map/hero/life/layout change
 * cannot adopt another record; a known clock rollback clears that scope.
 * Save only on genuinely new observed room IDs (or necessary invalidation).
 * No server, geometry, hidden contents, dynamic door state or per-paint I/O. */
export function knownRoomMemory(storage?:StoragePort){
 const rows=new Map<string,Row>();let active='',lastTick=-1
 try{
  const raw=storage?.getItem(roomMemoryKey)
  if(raw&&raw.length<=maxStorage){const value=JSON.parse(raw)
   if(value?.v===1&&Array.isArray(value.rows)&&value.rows.length<=maxRows)for(const record of value.rows){
    if(!validString(record?.scope,1024)||!validString(record.floor,256)||typeof record.stamp!=='string'||!/^[0-9a-f]{16}$/.test(record.stamp)||!validTick(record.tick)||!Array.isArray(record.rooms)||record.rooms.length>maxRooms||!record.rooms.every((v:unknown)=>validString(v,256)))continue
    rows.set(rowKey(record.scope,record.floor),{scope:record.scope,floor:record.floor,stamp:record.stamp,tick:record.tick,rooms:new Set<string>(record.rooms),durable:true})
   }
  }
 }catch{}
 const eraseScope=(scope:string)=>{let changed=false;for(const [k,v] of rows)if(v.scope===scope){rows.delete(k);changed=true}return changed}
 function persist(){
  while(rows.size>maxRows)rows.delete(rows.keys().next().value!)
  try{const serial=()=>JSON.stringify({v:1,rows:[...rows.values()].filter(r=>r.durable).map(({scope,floor,stamp,tick,rooms})=>({scope,floor,stamp,tick,rooms:[...rooms]}))})
   let value=serial();while(value.length>maxStorage&&rows.size){rows.delete(rows.keys().next().value!);value=serial()}
   storage?.setItem(roomMemoryKey,value)
  }catch{}
 }
 return {observe(w:World,scene:Scene,id:string,plan:Plan,f:Interior,shown:ReadonlySet<string>):ReadonlySet<string>{
  if(f.architecture!==10)return shown
  const p=w.players[id],{key:scope,durable}=scopeFor(w,scene,id),tick=w.t
  if(!p||!validTick(tick)||!validString(plan.id,256))return shown
  let dirty=false
  if(scope!==active){active=scope;lastTick=-1;for(const r of rows.values())if(r.scope===scope)lastTick=Math.max(lastTick,r.tick)}
  if(tick<lastTick)dirty=eraseScope(scope)
  lastTick=tick
  const {stamp,valid}=meta(f,plan),key=rowKey(scope,plan.id)
  let row=rows.get(key)
  if(row&&(row.stamp!==stamp||row.durable!==durable)){rows.delete(key);row=undefined;dirty=true}
  if(valid.size>maxRooms){if(dirty)persist();return shown}
  // A dead/disconnected body may display the existing static memory but
  // cannot record any new observation.
  if(p.online&&!p.vital.deceased&&p.hp>0){
   if(!row){row={scope,floor:plan.id,stamp,tick,rooms:new Set(),durable};rows.set(key,row)}
   for(const room of shown)if(valid.has(room)&&!row.rooms.has(room)){row.rooms.add(room);row.tick=tick;dirty=true}
  }
  if(dirty){if(row){rows.delete(key);rows.set(key,row)}persist()}
  const known=row?.rooms
  if(!known)return shown
  // Exact current visible geometry remains current even in an invalid or
  // older local record; unknown IDs cannot appear in the actual floor.
  if([...shown].every(r=>known.has(r)))return known
  return new Set([...known,...shown])
 }}
}
export type KnownRoomMemory=ReturnType<typeof knownRoomMemory>

const partitionSides=new WeakMap<Interior,WeakMap<Partition,readonly string[]>>()
/** V10 stores both identities on portals, but plain supporting fragments
 * only one owner. Derive the real opposite room from its local zone union,
 * never an invented neighbor or the broad rectangular room bounds. */
function sides(f:Interior,e:Partition){
 let cache=partitionSides.get(f);if(!cache){cache=new WeakMap();partitionSides.set(f,cache)}
 let ids=cache.get(e);if(ids)return ids
 const rooms=new Set([e.room,...(e.links??[])]),{a,b}=e.local,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
 if(len>.025){const x=(a.x+b.x)/2,y=(a.y+b.y)/2;for(const sign of [-1,1])for(const offset of [.08,.16]){
  const at={x:x-sign*dy/len*offset,y:y+sign*dx/len*offset},z=f.zones.find(z=>zoneContains(z,at))
  if(z){rooms.add(z.id);break}
 }}
 ids=[...rooms];cache.set(e,ids);return ids
}
export function partitionVisibility(f:Interior,e:Partition,shown:ReadonlySet<string>,known:ReadonlySet<string>){
 const ids=sides(f,e)
 return ids.some(id=>shown.has(id))?'visible':ids.some(id=>known.has(id))?'remembered':'unknown'
}
