/** A recovery episode belongs to one explicitly entered world and profile.
 * No commands are stored here. Only the same immutable URL may be retried. */
export const retryDelays=[350,700,1400,2400,3500,4000,4000,4000] as const
const retryable=new Set([1001,1005,1006,1011,1012,1013,4000,4001,4003])
export class RecoveryPlan{
 private epoch=0
 private wanted=false
 private joined=false
 private failures=0
 begin(){
  this.wanted=true;this.joined=false;this.failures=0
  return ++this.epoch
 }
 active(epoch:number){return this.wanted&&epoch===this.epoch}
 established(epoch:number){return this.active(epoch)&&this.joined}
 confirm(epoch:number){
  if(!this.active(epoch))return
  this.joined=true;this.failures=0
 }
 lost(epoch:number,code:number){
  if(!this.active(epoch))return
  if(!this.joined||!retryable.has(code)||this.failures>=retryDelays.length){this.cancel();return}
  const index=this.failures++
  return {attempt:index+1,total:retryDelays.length,delay:retryDelays[index]}
 }
 cancel(){this.wanted=false;this.joined=false;this.failures=0;this.epoch++}
}
/** Application receive watchdog: a half-open browser can lack a close event.
 * Hidden/throttled tabs and a stalled JS loop get a fresh grace window. The
 * server's native pong lease still owns actual profile release. */
export class ReceiveWatch{
 private lastMessage:number
 private lastPulse:number
 constructor(now:number){this.lastMessage=this.lastPulse=now}
 received(now:number){this.lastMessage=now}
 pulse(now:number,hidden:boolean,timeoutMs:number){
  if(hidden||now-this.lastPulse>2500)this.lastMessage=now
  this.lastPulse=now
  return !hidden&&now-this.lastMessage>=timeoutMs
 }
}
