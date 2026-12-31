/** Version-1 optional snapshot transport. Only the already-sanitized common frame participates in RFC 6902. Per-client data remains ordinary JSON. RFC operations use vendored fast-json-patch 3.1.1 (MIT) without modification. Old clients/servers retain full-snapshot contract. */
import {compare,applyPatch} from '../vendor/json-patch/index.mjs'
type JsonObject=Record<string,any>
const localKeys=['projectiles','events','fires','blood','insights','drops','inputAck','roomCapacity','motionGrant'] as const
const metaKeys=['snapshotV1','snapshotTick','snapshotBase','snapshotPatch'] as const
const own=(o:object,k:string)=>Object.hasOwn(o,k)
const keyframeTicks=100
export function roomSnapshots(){
 // A bounded history of public baselines allows a congested client to catch up
 // without sending a full oversized frame on every skipped tick. Diffs are
 // shared by clients with the same base; cap alternate computations per tick.
 const history=new Map<number,{value:JsonObject,bytes:number}>()
 const maxHistory=12,maxBytes=2*1024*1024,maxAlternates=4
 let previousTick:number|undefined,lastKeyframe=-Infinity,historyBytes=0
 function reset(){history.clear();historyBytes=0;previousTick=undefined;lastKeyframe=-Infinity}
 function capture(commonPrefix:string,tick:number,enabled:boolean){
  if(!enabled){reset();return undefined}
  const current=JSON.parse(commonPrefix+'}') as JsonObject
  const full=commonPrefix+',"snapshotV1":1,"snapshotTick":'+tick
  let forceFull=previousTick===undefined||tick<=previousTick||tick-lastKeyframe>=keyframeTicks
  if(previousTick!==undefined&&tick<=previousTick)reset()
  const byBase=new Map<number,string|undefined>()
  let alternatives=0
  function compactFor(base:number|undefined){
   if(forceFull||base===undefined||base>=tick)return undefined
   if(byBase.has(base))return byBase.get(base)
   const source=history.get(base)
   if(!source||alternatives>=maxAlternates)return undefined
   alternatives++
   const operations=compare(source.value,current,false)
   const prefix='{"snapshotV1":1,"snapshotTick":'+tick+',"snapshotBase":'+base+',"snapshotPatch":'+JSON.stringify(operations)
   const result=prefix.length<full.length*.80?prefix:undefined
   byBase.set(base,result)
   return result
  }
  const base=previousTick,compact=compactFor(base)
  if(!compact){lastKeyframe=tick;forceFull=true}
  const bytes=commonPrefix.length*2
  history.set(tick,{value:current,bytes});historyBytes+=bytes
  while(history.size>maxHistory||historyBytes>maxBytes&&history.size>1){
   const key=history.keys().next().value!
   historyBytes-=history.get(key)!.bytes;history.delete(key)
  }
  previousTick=tick
  return {full,compact,base,compactFor}
 }
 return {capture}
}
/** Per-connection decoder. Validates patch operations, blocks prototype modification,
 * and discards baseline/request full after invalid or gapped delta. */
export function snapshotReader(requestRefresh:()=>void=()=>{}){
 let common:JsonObject|undefined,waiting=false
 function missing(){
  common=undefined
  if(!waiting){waiting=true;requestRefresh()}
  return undefined
 }
 function read(packet:JsonObject):JsonObject|undefined{
  if(packet?.snapshotV1!==1){common=undefined;waiting=false;return packet}
  const tick=packet.snapshotTick
  if(!Number.isSafeInteger(tick))return missing()
  try{
   if(own(packet,'snapshotPatch')){
    if(!common||packet.snapshotBase!==common.t||tick<=common.t||!Array.isArray(packet.snapshotPatch))return missing()
    const result=applyPatch(common,packet.snapshotPatch,true,true,true) as unknown as {newDocument:JsonObject}
    common=result.newDocument
    if(!common||common.t!==tick||localKeys.some(k=>own(common!,k))||metaKeys.some(k=>own(common!,k)))return missing()
   }else{
    if(packet.t!==tick||!packet.players||!Array.isArray(packet.mobs))return missing()
    const base={...packet}
    for(const k of [...localKeys,...metaKeys])delete base[k]
    common=structuredClone(base)
    waiting=false
    const fresh={...packet}
    for(const k of metaKeys)delete fresh[k]
    return fresh
   }
   const frame=structuredClone(common)
   for(const k of localKeys)if(own(packet,k))frame[k]=packet[k]
   waiting=false
   return frame
  }catch{return missing()}
 }
 return {read}
}

