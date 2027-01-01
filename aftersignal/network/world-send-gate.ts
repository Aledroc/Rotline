import type {Cue} from '../sound/events.ts'
/** A presentation-only local writer gate. Callback means ws emitted into the
 * local socket, NOT that the remote player received/decoded it. No fixed-rate
 * limit, client ACK requirement or change to the authoritative simulation. */
export type WorldSendToken={tick:number,started:number}
export class WorldSendGate{
 enabled=true
 pending?:WorldSendToken
 private lastCue=0
 private retained=new Map<number,Cue>()
 private readonly cueLimit:number
 constructor(cueLimit=256){this.cueLimit=cueLimit}
 /** Preserve first-observation, already filtered local audible cues while
  * an older world message is still pending. If bounded storage is exhausted,
  * opt OUT of the experiment and merge all old + current actual cues into
  * the original ordinary send path; no hidden loss or arbitrary stale world. */
 retain(cues:readonly Cue[]){
  for(const cue of cues){
   if(cue.seq<=this.lastCue||this.retained.has(cue.seq))continue
   if(this.retained.size>=this.cueLimit){this.enabled=false;return false}
   this.retained.set(cue.seq,cue)
  }
  return true
 }
 packetCues(current:readonly Cue[]){
  if(!this.retained.size)return current
  const bySeq=new Map(this.retained)
  for(const cue of current)if(!bySeq.has(cue.seq))bySeq.set(cue.seq,cue)
  return [...bySeq.values()].sort((a,b)=>a.seq-b.seq)
 }
 /** Original-path bypass for a transient pose/projectile while an earlier
  * callback is pending. Keep that real callback, do not overwrite its token. */
 ordinaryQueued(cues:readonly Cue[]){
  for(const cue of cues)this.lastCue=Math.max(this.lastCue,cue.seq)
  this.retained.clear()
 }
 queued(tick:number,started:number,cues:readonly Cue[]){
  if(this.enabled&&this.pending)throw Error('World send gate already pending')
  this.ordinaryQueued(cues)
  if(!this.enabled)return undefined
  const token={tick,started};this.pending=token;return token
 }
 completed(token:WorldSendToken){if(this.pending===token){this.pending=undefined;return true}return false}
}
