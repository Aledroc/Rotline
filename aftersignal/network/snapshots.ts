/** Version-1 optional snapshot transport. Only the already-sanitized common frame participates in RFC 6902. Per-client data remains ordinary JSON. RFC operations use vendored fast-json-patch 3.1.1 (MIT) without modification. Old clients/servers retain full-snapshot contract. */
import {compare,applyPatch} from '../vendor/json-patch/index.mjs'
type JsonObject=Record<string,any>
const localKeys=['projectiles','events','fires','blood','insights','drops','inputAck','roomCapacity'] as const
const metaKeys=['snapshotV1','snapshotTick','snapshotBase','snapshotPatch'] as const
const own=(o:object,k:string)=>Object.hasOwn(o,k)
const keyframeTicks=100
export function roomSnapshots(){
 let previous:JsonObject|undefined,lastKeyframe=-Infinity
 function capture(commonPrefix:string,tick:number,enabled:boolean){
  if(!enabled){previous=undefined;lastKeyframe=-Infinity;return undefined}
  // Already privacy-redacted. Detached baseline, no mutable simulation references.
  const current=JSON.parse(commonPrefix+'}') as JsonObject
  const full=commonPrefix+',"snapshotV1":1,"snapshotTick":'+tick
  let compact:string|undefined,base:number|undefined
  if(previous&&tick>previous.t&&tick-lastKeyframe<keyframeTicks){
   const operations=compare(previous,current,false)
   base=previous.t
   const prefix='{"snapshotV1":1,"snapshotTick":'+tick+',"snapshotBase":'+base+',"snapshotPatch":'+JSON.stringify(operations)
   if(prefix.length<full.length*.80)compact=prefix
  }
  if(!compact)lastKeyframe=tick
  previous=current
  return {full,compact,base}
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
    common=applyPatch(common,packet.snapshotPatch,true,true,true).newDocument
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
