/** One native wooden crate model in world metres. Placed/joint art uses the
 * original ground projection and shadow; the held prop uses the same faces
 * and well in its articulated actor layer, without a second ground shadow. */
export const crateHalfLength=.34,crateHalfWidth=.205,crateHeight=.36
type Project=(x:number,y:number,z?:number)=>number[]
export function paintNativeCrate(c:CanvasRenderingContext2D,point:Project,ground:Project,filled:boolean|undefined,shadow=true,outlineScale=1){
 type P=number[]
 const poly=(fill:string,pts:P[],stroke='#302d25')=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=1.05*outlineScale;c.stroke()}
 const stroke=(col:string,a:P,b:P)=>{c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.strokeStyle=col;c.lineWidth=.75*outlineScale;c.stroke()}
 const prism=(x:number,y:number,l:number,b:number,low:number,high:number,colors:[string,string,string])=>{
  const corners=[[-l,-b],[l,-b],[l,b],[-l,b]],a=corners.map(([u,n])=>point(x+u,y+n,low)),t=corners.map(([u,n])=>point(x+u,y+n,high))
  const faces=corners.map((_,i)=>{const j=(i+1)%4,p=[a[i],a[j],t[j],t[i]];return {p,depth:(a[i][1]+a[j][1])/2,fill:colors[i%2]}}).sort((a,b)=>a.depth-b.depth)
  for(const f of faces.slice(-2))poly(f.fill,f.p)
  poly(colors[2],t)
 }
 const l=crateHalfLength,b=crateHalfWidth,h=crateHeight
 if(shadow)poly('#17272470',[ground(-l-.06,-b-.06),ground(l+.07,-b-.03),ground(l+.07,b+.07),ground(-l-.03,b+.07)],'#17272444')
 prism(0,0,l,b,0,h,['#69513b','#826344','#b09770'])
 poly('#382e23',[point(-l+.045,-b+.04,h+.003),point(l-.045,-b+.04,h+.003),point(l-.045,b-.04,h+.003),point(-l+.045,b-.04,h+.003)])
 if(filled){
  prism(-.13,0,.10,.115,h-.06,h+.02,['#535e4e','#6a7860','#8d9675'])
  prism(.12,.015,.10,.103,h-.055,h+.035,['#816e4e','#97815c','#c7b387'])
 }
 for(const y of [-b,b]){
  prism(0,y,l,.025,h-.015,h+.018,['#705739','#8d6b47','#b99a69'])
  for(const z of [.105,.23])stroke('#382e2388',point(-l,y,z),point(l,y,z))
 }
 for(const x of [-l,l])prism(x,0,.025,b,h-.015,h+.018,['#705739','#8d6b47','#b99a69'])
}
