/** Negotiated experimental separation of one-time contacts from replaceable
 * presentation state. No input, persistence or simulation authority here. */
import type {Cue} from '../sound/events.ts'
import type {PreparedContact} from '../sound/contact.ts'
import {foley} from '../sound/foley.ts'

export const eventLaneClose=4009
export const eventLaneMaxBatches=64,eventLaneMaxBytes=128*1024
const sendBytes=16*1024
export function eventLaneRequested(query:URLSearchParams,enabled:boolean){
 return enabled&&query.get('snapshot')==='1'&&query.get('eventLane')==='1'&&query.get('pose')!=='1'&&query.get('flow')!=='1'&&query.get('aoi')!=='1'
}
type Patch={op:string,path:string,value?:unknown}
const playerScalar=/^\/players\/[^/]+\/(?:x|y|hp|food|water|energy|alertness|panic|morale|cleanliness|fever|rest|recoil|weaponYaw|aimYaw|weaponSpread|motion\/(?:yaw|pace|distance|step|crouch)|vital\/(?:waterCost|wet|cold|heat|lastSample)|body\/\d+\/remaining)$/
const mobScalar=/^\/mobs\/\d+\/(?:x|y|hp|cool|strike\/(?:x|y))$/
const roadScalar=/^\/roadVehicles\/\d+\/(?:x|y|yaw|speed|fuelMl)$/
const vanScalar=/^\/sites\/1\/(?:x|y|yaw|speed)$/
/** Unknown fields, boolean/discrete transitions, structure, injury episodes,
 * seats, doors, lifecycle, attacks and work are always critical. */
export function criticalPresentation(operations:readonly Patch[]){
 return operations.some(op=>op.op!=='replace'||typeof op.value!=='number'||!Number.isFinite(op.value)||
  !(op.path==='/t'||op.path==='/eventSerial'||playerScalar.test(op.path)||mobScalar.test(op.path)||roadScalar.test(op.path)||vanScalar.test(op.path)))
}
export type EventContact={cue:Cue,attacked:boolean,prepared?:PreparedContact}
export type EventBatch={seq:number,tick:number,hp:number,contacts:EventContact[]}
type State={tick:number,ack?:number,signature:string,projectiles:boolean,hp:number}
type Gate=State&{criticalTick:number,privateScreen:boolean}
const maxCue=(cues:readonly Cue[],initial=0)=>cues.reduce((n,c)=>Math.max(n,c.seq),initial)
export class EventLane{
 private lastCue=0
 private sequence=0
 private queue:{json:string,bytes:number,count:number}[]=[]
 private queuedBytes=0
 private lastState?:State
 private pendingWorld=0
 get established(){return this.lastState!==undefined}
 get queued(){return this.queue.length}
 get bytes(){return this.queuedBytes}
 get cursor(){return this.lastCue}
 /** Initial native full frame keeps the original authorized active cues.
  * From the next tick, observation and delivery are independent of state. */
 initialize(cues:readonly Cue[]){this.lastCue=maxCue(cues,this.lastCue)}
 collect(tick:number,hp:number,cues:readonly Cue[],prepare:(cue:Cue)=>PreparedContact|undefined,attacked:(cue:Cue)=>boolean){
  if(!this.established)return {ok:true,count:0}
  const fresh=cues.filter(c=>c.seq>this.lastCue)
  if(!fresh.length)return {ok:true,count:0}
  if(fresh.length>4096||this.queue.length>=eventLaneMaxBatches)return {ok:false,count:0}
  const batch:EventBatch={seq:this.sequence+1,tick,hp,contacts:fresh.map(cue=>({cue,attacked:attacked(cue),prepared:prepare(cue)}))}
  const json=JSON.stringify(batch),bytes=json.length*3+1 // bounded UTF-8 upper estimate
  if(this.queue.length>=eventLaneMaxBatches||this.queuedBytes+bytes>eventLaneMaxBytes)return {ok:false,count:0}
  this.queue.push({json,bytes,count:fresh.length});this.queuedBytes+=bytes;this.sequence++;this.lastCue=maxCue(fresh,this.lastCue)
  return {ok:true,count:fresh.length}
 }
 take(){
  if(!this.queue.length)return
  let bytes=0,count=0,n=0
  while(n<this.queue.length){const b=this.queue[n];if(n&&bytes+b.bytes>sendBytes)break;bytes+=b.bytes;count+=b.count;n++}
  const batches=this.queue.splice(0,n);this.queuedBytes-=bytes
  return {packet:'{"eventLaneV1":1,"eventBatches":['+batches.map(b=>b.json).join(',')+']}',count,batches:n}
 }
 /** At most ONE extra 50ms step coalesced, only during a pending local
  * write. A callback is not a peer ACK. The next state uses last sent base. */
 reason(s:Gate):'initial'|'critical'|'ack'|'private'|'projectile'|'health'|'age'|'ready'|'coalesce'{
  const prev=this.lastState
  if(!prev)return 'initial'
  if(s.criticalTick>prev.tick)return 'critical'
  if(s.ack!==prev.ack)return 'ack'
  if(s.projectiles||prev.projectiles)return 'projectile'
  if(s.signature!==prev.signature)return 'private'
  if(s.privateScreen||s.hp<prev.hp-1)return 'health'
  if(s.tick!==prev.tick+1)return 'age'
  return this.pendingWorld?'coalesce':'ready'
 }
 sent(s:State){this.lastState=s;this.pendingWorld++}
 settled(){this.pendingWorld=Math.max(0,this.pendingWorld-1)}
}
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
const integer=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
/** Ordered WS batches, not world patches. A gap/malformed packet is fatal:
 * a state refresh cannot reconstruct a consumed one-time observation. */
export function eventLaneReader(){
 let sequence=0,tick=-1,lastCue=0,started=false
 return {
  start(at:number,cues:readonly Cue[]){if(!started){started=true;tick=at;lastCue=maxCue(cues)}},
  read(packet:Record<string,any>):EventBatch[]|undefined{
   if(!started||packet.eventLaneV1!==1||!Array.isArray(packet.eventBatches)||!packet.eventBatches.length||packet.eventBatches.length>eventLaneMaxBatches)return
   const batches=packet.eventBatches as EventBatch[];let next=sequence,at=tick,seen=lastCue,count=0
   for(const batch of batches){
    if(!batch||batch.seq!==next+1||!integer(batch.tick)||batch.tick<=at||!finite(batch.hp)||!Array.isArray(batch.contacts)||!batch.contacts.length)return
    next=batch.seq;at=batch.tick
    for(const c of batch.contacts){
     const e=c?.cue,p=c?.prepared
     if(++count>4096||!e||!integer(e.seq)||e.seq<=seen||!integer(e.t)||e.t>at||!finite(e.x)||!finite(e.y)||typeof e.type!=='string'||Object.hasOwn(e,'emitter')||typeof c.attacked!=='boolean'||c.attacked&&e.type!=='hurt')return
     if(p!==undefined&&(!p||!finite(p.dx)||!finite(p.dy)||!finite(p.distance)||!finite(p.radius)||p.distance<0||p.radius<=0||p.distance>p.radius||typeof p.clear!=='boolean'||!Object.hasOwn(foley,p.kind)))return
     seen=e.seq
    }
   }
   sequence=next;tick=at;lastCue=seen;return batches
  }
 }
}
