/** Optional presentation-only flow control. Four outstanding authoritative
 * snapshots per negotiated client; the browser acknowledges parsed frames on
 * its existing input heartbeat. No command authority or world tick changes. */
export const maxPendingFrames=4
export class FrameFlow{
 private ticks:number[]=[]
 private newest=-1
 canSend(){return this.ticks.length<maxPendingFrames}
 pending(){return this.ticks.length}
 sent(tick:number){if(!this.canSend()||!Number.isSafeInteger(tick)||tick<=this.newest)return false;this.ticks.push(tick);this.newest=tick;return true}
 acknowledge(tick:unknown){
  if(typeof tick!=='number'||!Number.isSafeInteger(tick)||tick<0||tick>this.newest)return false
  const n=this.ticks.findIndex(t=>t>tick),count=n<0?this.ticks.length:n
  if(!count)return false
  this.ticks.splice(0,count);return true
 }
 refresh(){this.ticks.length=0;this.newest=-1}
}
