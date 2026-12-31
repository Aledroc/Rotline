/** Version-1 optional snapshot transport. Only the already-sanitized common frame participates in RFC 6902. Per-client data remains ordinary JSON. RFC operations use vendored fast-json-patch 3.1.1 (MIT) without modification. Old clients/servers retain full-snapshot contract. */
import {compare,applyPatch} from '../vendor/json-patch/index.mjs'
import type {InterestMob,InterestBudget} from './interest.ts'
type JsonObject=Record<string,any>
const localKeys=['projectiles','events','fires','blood','insights','drops','inputAck','roomCapacity','motionGrant'] as const
const interestKeys=['interestV1','interestGroup','interestBase','interestPatch','interestMobs'] as const
const metaKeys=['snapshotV1','snapshotTick','snapshotBase','snapshotPatch',...interestKeys] as const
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
 function capture(commonPrefix:string,tick:number,enabled:boolean,interestEnabled=false){
  if(!enabled){reset();return undefined}
  const current=JSON.parse(commonPrefix+'}') as JsonObject
  const full=commonPrefix+',"snapshotV1":1,"snapshotTick":'+tick
  let forceFull=previousTick===undefined||tick<=previousTick||tick-lastKeyframe>=keyframeTicks
  if(previousTick!==undefined&&tick<=previousTick)reset()
  const byBase=new Map<number,string|undefined>()
  const operationsByBase=interestEnabled?new Map<number,ReturnType<typeof compare>>():undefined
  const projectedByBase=interestEnabled?new Map<number,string>():undefined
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
   operationsByBase?.set(base,operations)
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
  // Optional projection shares the same parsed current state, history, and
  // compare() output. Only remove the mob subtree's patch operations; never
  // diff the global roster once per interest group. Both serialized forms
  // are lazy, so ordinary/clustered rooms do not pay for a second frame.
  let projectedFull:string|undefined
  function interestFull(){
   return projectedFull??=JSON.stringify({...current,mobs:[]}).slice(0,-1)+',"snapshotV1":1,"snapshotTick":'+tick
  }
  function interestCompactFor(previous:number|undefined){
   if(!compactFor(previous)||previous===undefined)return undefined
   const cached=projectedByBase?.get(previous)
   if(cached!==undefined)return cached
   const source=operationsByBase?.get(previous)
   if(!source)return undefined
   const operations=source.filter(op=>op.path!=='/mobs'&&!op.path.startsWith('/mobs/'))
   const prefix='{"snapshotV1":1,"snapshotTick":'+tick+',"snapshotBase":'+previous+',"snapshotPatch":'+JSON.stringify(operations)
   projectedByBase!.set(previous,prefix)
   return prefix
  }
  function interestBudget():InterestBudget{
   const projected=interestCompactFor(base)
   const removed=compact&&projected?compact.length-projected.length:full.length-interestFull().length
   return {removed,compact:!!(compact&&projected),entry:Math.max(4096,Math.min(32768,Math.floor(full.length/8)))}
  }
  return {full,compact,base,compactFor,mobs:current.mobs as InterestMob[],interestFull,interestCompactFor,interestBudget}
 }
 return {capture}
}
/** Per-connection decoder. Validates patch operations, blocks prototype modification,
 * and discards baseline/request full after invalid or gapped delta. */
export function snapshotReader(requestRefresh:()=>void=()=>{}){
 let common:JsonObject|undefined,waiting=false
 let interest:{group:string,tick:number,mobs:InterestMob[]}|undefined
 let interestMode=false
 function missing(){
  common=undefined;interest=undefined;interestMode=false
  if(!waiting){waiting=true;requestRefresh()}
  return undefined
 }
 function finish(frame:JsonObject,packet:JsonObject,tick:number,projected:boolean,full:boolean){
  if(!projected){
   interest=undefined;interestMode=false
   return frame
  }
  // An AOI baseline deliberately has an empty global mobs array. Require
  // the separate full group or exact group patch on EVERY projected frame.
  const group=packet.interestGroup,hasFull=own(packet,'interestMobs'),hasPatch=own(packet,'interestPatch')
  if(typeof group!=='string'||!group.length||group.length>128||!Array.isArray(common?.mobs)||
     common!.mobs.length!==0||hasFull===hasPatch)return missing()
  if(hasFull){
   if(!Array.isArray(packet.interestMobs)||packet.interestMobs.length>512||own(packet,'interestBase'))return missing()
   interest={group,tick,mobs:structuredClone(packet.interestMobs)}
  }else{
   if(full||!interest||interest.group!==group||packet.interestBase!==interest.tick||tick<=interest.tick||
      !Array.isArray(packet.interestPatch))return missing()
   const result=applyPatch(interest.mobs,packet.interestPatch,true,true,true) as unknown as {newDocument:InterestMob[]}
   if(!Array.isArray(result.newDocument)||result.newDocument.length>512)return missing()
   interest={group,tick,mobs:result.newDocument}
  }
  interestMode=true
  // Keep the group's internal baseline independent from client presentation
  // or inventory changes, just like the normal decoded common frame.
  frame.mobs=structuredClone(interest.mobs)
  return frame
 }
 function read(packet:JsonObject):JsonObject|undefined{
  if(packet?.snapshotV1!==1){common=undefined;interest=undefined;interestMode=false;waiting=false;return packet}
  const tick=packet.snapshotTick,projected=packet.interestV1===1
  if(!Number.isSafeInteger(tick)||!projected&&interestKeys.some(k=>own(packet,k)))return missing()
  try{
   if(own(packet,'snapshotPatch')){
    if(!common||projected!==interestMode||packet.snapshotBase!==common.t||tick<=common.t||!Array.isArray(packet.snapshotPatch))return missing()
    const result=applyPatch(common,packet.snapshotPatch,true,true,true) as unknown as {newDocument:JsonObject}
    common=result.newDocument
    if(!common||common.t!==tick||localKeys.some(k=>own(common!,k))||metaKeys.some(k=>own(common!,k)))return missing()
   }else{
    if(packet.t!==tick||!packet.players||!Array.isArray(packet.mobs))return missing()
    const base={...packet}
    for(const k of [...localKeys,...metaKeys])delete base[k]
    common=structuredClone(base)
    const fresh={...packet}
    for(const k of metaKeys)delete fresh[k]
    const frame=finish(fresh,packet,tick,projected,true)
    if(frame)waiting=false
    return frame
   }
   const frame=structuredClone(common)
   for(const k of localKeys)if(own(packet,k))frame[k]=packet[k]
   const finished=finish(frame,packet,tick,projected,false)
   if(finished)waiting=false
   return finished
  }catch{return missing()}
 }
 return {read}
}
