/** Optional presentation-only cadence. Simulation, all actions and private
 * receipts stay at the ordinary 20Hz step. Existing snapshotV1 supports a
 * skipped common tick exactly; no new packet or client negotiation. */
export const cadenceEnterPeers=16,cadenceEnterSteps=12,cadenceExitSteps=40
type Peer={phase:0|1,last?:number,critical?:string,urgent:boolean}
export class SnapshotCadence<T extends object>{
 private peers=new Map<T,Peer>()
 private phases=[0,0]
 private high=0
 private low=0
 private running=false
 private readonly enabled:boolean
 constructor(enabled:boolean){this.enabled=enabled}
 join(peer:T){if(this.enabled&&!this.peers.has(peer)){const phase:0|1=this.phases[0]<=this.phases[1]?0:1;this.peers.set(peer,{phase,urgent:true});this.phases[phase]++}}
 leave(peer:T){const p=this.peers.get(peer);if(p){this.phases[p.phase]--;this.peers.delete(peer)}}
 has(peer:T){return this.peers.has(peer)}
 active(){return this.running}
 /** Sustained heavy room only. Never impose a player admission limit or
  * lower the simulation rate. Hysteresis prevents a mode toggle per mob. */
 observe(heavy:boolean){
  if(!this.enabled)return
  const sufficient=this.peers.size>=cadenceEnterPeers&&heavy
  if(sufficient){this.high++;this.low=0;if(this.high>=cadenceEnterSteps){this.running=true;this.high=cadenceEnterSteps}}
  else{this.high=0;if(++this.low>=cadenceExitSteps||this.peers.size<8){this.running=false;this.low=cadenceExitSteps}}
 }
 urgent(peer:T){const p=this.peers.get(peer);if(p)p.urgent=true}
 allow(peer:T,tick:number,critical?:string,full=false){
  const p=this.peers.get(peer)
  if(p?.last!==undefined&&tick<=p.last)return false
  if(!this.running||!p||p.last===undefined||full||p.urgent||critical!==p.critical)return true
  // Stable alternating cohort with a hard maximum of two sim ticks since
  // the last actual send. Backpressure is checked by the existing caller.
  return tick-p.last>=2||tick%2===p.phase
 }
 sent(peer:T,tick:number,critical?:string){const p=this.peers.get(peer);if(p){p.last=tick;p.critical=critical;p.urgent=false}}
}
