import {crateRaised} from './crate-carry.ts'
import type {GroundItem} from './model.ts'
/** World-metre furniture art in the native isometric scene; no floor icon
 * enlarged into furniture. Faces are depth sorted for all camera rotations. */
export function paintStorage(c:CanvasRenderingContext2D,v:GroundItem,xy:(x:number,y:number,h?:number)=>number[]){
 const s=v.storage;if(!s)return
 const lift=s.kind==='crate'?crateRaised(v):0,ground=(x:number,y:number,z=0)=>xy(v.x+x*Math.cos(s.yaw)-y*Math.sin(s.yaw),v.y+x*Math.sin(s.yaw)+y*Math.cos(s.yaw),z),point=(x:number,y:number,z=0)=>ground(x,y,z+lift)
 type P=number[]
 const poly=(fill:string,pts:P[],stroke='#302d25')=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=1.05;c.stroke()}
 const stroke=(col:string,a:P,b:P)=>{c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.strokeStyle=col;c.lineWidth=.75;c.stroke()}
 const prism=(x:number,y:number,l:number,b:number,low:number,high:number,colors:[string,string,string])=>{
  const corners=[[-l,-b],[l,-b],[l,b],[-l,b]],a=corners.map(([u,n])=>point(x+u,y+n,low)),t=corners.map(([u,n])=>point(x+u,y+n,high))
  const faces=corners.map((_,i)=>{const j=(i+1)%4,p=[a[i],a[j],t[j],t[i]];return {p,depth:(a[i][1]+a[j][1])/2,fill:colors[i%2]}}).sort((a,b)=>a.depth-b.depth)
  for(const f of faces.slice(-2))poly(f.fill,f.p)
  poly(colors[2],t)
 }
 c.save()
 if(s.kind==='crate'){
  const l=.34,b=.205,h=.36
  // Low shadow, lower body and open inner well. Real stock presence changes
  // the well silhouette without leaking item identities to distant viewers.
  poly('#17272470',[ground(-l-.06,-b-.06),ground(l+.07,-b-.03),ground(l+.07,b+.07),ground(-l-.03,b+.07)],'#17272444')
  prism(0,0,l,b,0,h,['#69513b','#826344','#b09770'])
  poly('#382e23',[point(-l+.045,-b+.04,h+.003),point(l-.045,-b+.04,h+.003),point(l-.045,b-.04,h+.003),point(-l+.045,b-.04,h+.003)])
  if(s.filled){
   prism(-.13,0,.10,.115,h-.06,h+.02,['#535e4e','#6a7860','#8d9675'])
   prism(.12,.015,.10,.103,h-.055,h+.035,['#816e4e','#97815c','#c7b387'])
  }
  for(const y of [-b,b]){
   prism(0,y,l,.025,h-.015,h+.018,['#705739','#8d6b47','#b99a69'])
   for(const z of [.105,.23])stroke('#382e2388',point(-l,y,z),point(l,y,z))
  }
  for(const x of [-l,l])prism(x,0,.025,b,h-.015,h+.018,['#705739','#8d6b47','#b99a69'])
 }else if(s.kind==='board'){
  // Real wall bulletin board. Offset the existing wall-mount anchor back
  // toward its backing wall, with a slim framed cork face and pinned sheets.
  const side=s.side??1,y=-.20*side,front=y+.038*side;
  prism(0,y,.425,.034,1.08,1.63,['#584536','#70573f','#af895b'])
  poly('#a78960',[point(-.38,front,1.13),point(.38,front,1.13),point(.38,front,1.58),point(-.38,front,1.58)],'#6a5039')
  for(const [x,z,w,h,col] of [[-.27,1.23,.20,.26,'#d7cdb5'],[.01,1.30,.24,.20,'#b3c0ad'],[.12,1.15,.22,.11,'#ccb78e']] as const){
   poly(col,[point(x,front+.004*side,z),point(x+w,front+.004*side,z),point(x+w,front+.004*side,z+h),point(x,front+.004*side,z+h)],'#4b4b3b')
   for(let i=1;i<=2;i++)stroke('#756f5c99',point(x+.025,front+.009*side,z+h*i/3),point(x+w-.025,front+.009*side,z+h*i/3))
  }
  stroke('#55412e',point(-.42,front,1.08),point(.42,front,1.08))
 }else{
  // Raised board and two brackets: same authored 0.98m wall span.
  for(const x of [-.37,.37])prism(x,0,.035,.12,.64,.91,['#5a625c','#46514d','#859088'])
  prism(0,0,.49,.16,.86,.94,['#705a45','#8a7050','#b69b71'])
  for(const y of [-.095,.03])stroke('#765c3d',point(-.475,y,.946),point(.475,y,.946))
  if(s.filled){
   prism(-.26,0,.14,.105,.94,1.12,['#626b58','#515d50','#8e9877'])
   prism(.10,.01,.12,.11,.94,1.07,['#78674c','#8e7c5a','#bba77e'])
  }
 }
 c.restore()
}
