/** Exact optional position vector representation. Negotiated independently
 * of ordinary snapshotV1, never authority: only published x/y values.
 * All other common RFC6902 fields and recipient suffix are unchanged.
 * No precision/cadence/visibility changes. Experimental operator opt-in. */
import {snapshotReader} from './snapshots.ts'
type JsonObject=Record<string,any>
const has=(x:object,key:string)=>Object.hasOwn(x,key)
export function poseRequested(query:URLSearchParams,enabled:boolean){
 return enabled&&query.get('snapshot')==='1'&&query.get('pose')==='1'&&query.get('flow')!=='1'&&query.get('aoi')!=='1'
}
/** Project the already-sanitized public object once per room/tick.
 * Copy only actor records, leave the original exact ordinary projection and
 * authoritative World untouched. Native JSON encoding normalizes optional
 * fields/numbers exactly as ordinary commonFrame; roomSnapshots owns parse.
 * Sorted player IDs / native mob array order are the wire ordering contract. */
export function posePrefix(source:JsonObject){
 if(!source.players||Array.isArray(source.players)||!Array.isArray(source.mobs))return undefined
 const playerXY:number[]=[],mobXY:number[]=[],players:JsonObject={},mobs:JsonObject[]=[]
 for(const [id,p] of Object.entries(source.players) as [string,JsonObject][]){
  const {x,y,...other}=p
  if(!Number.isFinite(x)||!Number.isFinite(y))return undefined
  players[id]=other
 }
 for(const id of Object.keys(source.players).sort()){const p=source.players[id];playerXY.push(p.x,p.y)}
 for(const m of source.mobs){
  const {x,y,...other}=m
  if(!Number.isFinite(x)||!Number.isFinite(y))return undefined
  mobXY.push(x,y);mobs.push(other)
 }
 return {common:JSON.stringify({...source,players,mobs}).slice(0,-1),suffix:',"poseV1":1,"playerXY":'+JSON.stringify(playerXY)+',"mobXY":'+JSON.stringify(mobXY)}
}
export function poseSnapshotReader(requestRefresh:()=>void=()=>{}){
 let waiting=false,projected=false,reader=snapshotReader(missing)
 function missing(){if(!waiting){waiting=true;requestRefresh()}return undefined}
 function invalidate(){reader=snapshotReader(missing);projected=false;return missing()}
 function read(raw:JsonObject){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return invalidate()
  const packed=has(raw,'poseV1'),delta=has(raw,'snapshotPatch')
  if(!packed){
   if(has(raw,'playerXY')||has(raw,'mobXY')||projected&&raw.snapshotV1===1&&delta)return invalidate()
   const frame=reader.read(raw)
   if(frame){projected=false;waiting=false}
   return frame
  }
  if(raw.poseV1!==1||raw.snapshotV1!==1||delta&&!projected)return invalidate()
  const {poseV1,playerXY,mobXY,...base}=raw,frame=reader.read(base)
  if(!frame)return undefined
  if(has(frame,'poseV1')||has(frame,'playerXY')||has(frame,'mobXY')||!frame.players||Array.isArray(frame.players)||!Array.isArray(frame.mobs))return invalidate()
  const ids=Object.keys(frame.players).sort()
  if(!Array.isArray(playerXY)||playerXY.length!==2*ids.length||!Array.isArray(mobXY)||mobXY.length!==2*frame.mobs.length)return invalidate()
  // The trusted native reader returns a fully detached presentation for a
  // delta (structuredClone(common)). Only on a full packet are nested
  // actor records still shared with incoming raw. Reuse the already
  // detached delta records, and copy full outer actor records before
  // inserting positions. Neither path mutates the native common baseline
  // or the input packet. Invalid partial work is discarded with reader.
  const players=delta?frame.players:{...frame.players},mobs=delta?frame.mobs:frame.mobs.slice()
  for(let i=0;i<ids.length;i++){
   const id=ids[i],p=players[id],x=playerXY[2*i],y=playerXY[2*i+1]
   if(!p||typeof p!=='object'||Array.isArray(p)||has(p,'x')||has(p,'y')||!Number.isFinite(x)||!Number.isFinite(y))return invalidate()
   const target=delta?p:(players[id]={...p});target.x=x;target.y=y
  }
  for(let i=0;i<mobs.length;i++){
   const m=mobs[i],x=mobXY[2*i],y=mobXY[2*i+1]
   if(!m||typeof m!=='object'||Array.isArray(m)||has(m,'x')||has(m,'y')||!Number.isFinite(x)||!Number.isFinite(y))return invalidate()
   const target=delta?m:(mobs[i]={...m});target.x=x;target.y=y
  }
  frame.players=players;frame.mobs=mobs
  projected=true;waiting=false;return frame
 }
 return {read}
}

