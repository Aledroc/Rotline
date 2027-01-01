/** Display-only field-camera wheel zoom. Input and world projection use
 * the last actually painted scale; the target is separate for tile/body
 * interest advertisement. No simulation clock, networking or DOM state. */
export const fieldZoomDuration=150
export const fieldZoomMin=11,fieldZoomMax=35
const clamp=(v:number)=>Math.max(fieldZoomMin,Math.min(fieldZoomMax,v))
export function fieldCameraZoom(initial=21){
 let shown=clamp(Number.isFinite(initial)?initial:21),target=shown,from=shown,started=-Infinity
 function wheel(delta:number,now:number){
  if(!Number.isFinite(delta)||!delta||!Number.isFinite(now))return false
  const direction=-Math.sign(delta),pending=Math.sign(target-shown)
  // Reversing an unfinished wheel animation starts from the actual canvas,
  // not its abandoned endpoint. Repeated same-direction notches accumulate.
  const next=clamp((pending&&pending!==direction?shown:target)+direction*2)
  if(next===target)return false
  from=shown;target=next;started=now;return true
 }
 function paint(now:number){
  const before=shown,active=shown!==target
  if(!active||!Number.isFinite(now))return {zoom:shown,changed:false,settled:false}
  const elapsed=Math.max(0,Math.min(1,(now-started)/fieldZoomDuration))
  // Time-based, quick initial response and exact finite settle, regardless
  // of 60/120Hz refresh or an occasional expensive draw.
  if(elapsed>=1)shown=target
  else shown=from+(target-from)*(1-(1-elapsed)**3)
  return {zoom:shown,changed:shown!==before,settled:shown===target}
 }
 function cancel(){target=from=shown;started=-Infinity}
 return {wheel,paint,cancel,get shown(){return shown},get target(){return target},get active(){return shown!==target},get conservative(){return Math.min(shown,target)}}
}
