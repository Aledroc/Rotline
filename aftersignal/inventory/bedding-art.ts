import {bedPoint,bedSpecs,type BedPose} from './bedding-shape.ts'
import {paintPerson} from '../characters/rig.ts'
import type {Look,Clothing} from '../characters/catalog.ts'
type Project=(x:number,y:number,h?:number)=>number[]
function drawing(c:CanvasRenderingContext2D,v:BedPose,xy:Project){
 const p=(x:number,y:number,z=0)=>{const q=bedPoint(v,x,y);return xy(q.x,q.y,z)}
 const poly=(pts:number[][],fill:string,stroke='#334339')=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=.85;c.stroke()}
 const line=(pts:number[][],color:string)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=.8;c.stroke()}
 return {p,poly,line}
}
/** Original measured soft bedding. A pad, sleeping bag, thick mattress and
 * rough rug have actual different side thickness, seams and silhouettes. */
export function paintBedding(c:CanvasRenderingContext2D,v:BedPose,xy:Project){
 const {p,poly,line}=drawing(c,v,xy),{l,b,h}=bedSpecs[v.bedding.kind],kind=v.bedding.kind
 const corners=[[-l,-b],[l,-b],[l,b],[-l,b]],floor=corners.map(([x,y])=>p(x,y)),high=corners.map(([x,y])=>p(x,y,h))
 c.save();poly([p(-l-.04,-b-.04),p(l+.07,-b-.04),p(l+.07,b+.07),p(-l-.04,b+.07)],'#1b2b2b55','#263b3244')
 const colors=kind==='home_01'?['#827b65','#a7a18a','#d2c8ac']:kind==='camp_02'?['#576b50','#72815b','#96a483']:kind==='camp_03'?['#617c78','#536e69','#83a39a']:['#695e49','#8a7452','#ac926b']
 const faces=corners.map((_,i)=>{const n=(i+1)%4;return {pts:[floor[i],floor[n],high[n],high[i]],depth:(floor[i][1]+floor[n][1])*.5,i}}).sort((a,b)=>a.depth-b.depth)
 for(const f of faces.slice(-2))poly(f.pts,colors[f.i%2])
 if(kind==='camp_02'){
  const shape=[p(-l,-b*.58,h),p(-l*.78,-b,h),p(l*.80,-b*.77,h),p(l,-b*.50,h),p(l,b*.50,h),p(l*.80,b*.77,h),p(-l*.78,b,h),p(-l,b*.58,h)]
  poly(shape,colors[2]);poly([p(-l*.92,-b*.55,h+.01),p(-l*.55,-b*.65,h+.01),p(-l*.55,b*.65,h+.01),p(-l*.92,b*.55,h+.01)],'#596748','#465341')
  line([p(-l*.45,b*.1,h+.01),p(l*.9,b*.1,h+.01)],'#455b43')
 }else{
  poly(high,colors[2]);if(kind==='home_01'){
   for(const x of [-.6,-.2,.2,.6])line([p(x,-b+.04,h+.004),p(x,b-.04,h+.004)],'#9c9a8155')
  }else for(const x of [-.72,-.36,0,.36,.72])line([p(x,-b+.02,h+.004),p(x,b-.02,h+.004)],colors[0])
 }
 if(v.bedding.pillow)poly([p(-l+.065,-b*.75,h+.10),p(-l+.40,-b*.75,h+.10),p(-l+.40,b*.75,h+.10),p(-l+.065,b*.75,h+.10)],'#e0d8bc','#827f6b')
 if(v.bedding.blanket)paintBlanket(c,v,xy)
 c.restore()
}
export function paintBlanket(c:CanvasRenderingContext2D,v:BedPose,xy:Project){
 if(!v.bedding.blanket)return
 const {p,poly,line}=drawing(c,v,xy),{l,b,h}=bedSpecs[v.bedding.kind]
 poly([p(-l*.40,-b*.91,h+.063),p(l*.91,-b*.91,h+.063),p(l*.91,b*.91,h+.063),p(-l*.40,b*.91,h+.063)],'#8d815f','#665b43')
 for(const x of [-l*.34,l*.70,l*.82])line([p(x,-b*.90,h+.065),p(x,b*.90,h+.065)],'#c1a779')
}
/** Reuse the original actor rig without weapon or walking pose. Orient its
 * actual image along the physical bed, lie on top rather than standing. */
export function paintRestingPerson(c:CanvasRenderingContext2D,head:number[],foot:number[],look:Look,gear:Clothing,time:number){
 const dx=head[0]-foot[0],dy=head[1]-foot[1]
 const kit={...gear};delete kit.back;delete kit.waist
 c.save();c.translate(foot[0],foot[1]);c.rotate(Math.atan2(dx,-dy));paintPerson(c,0,0,Math.hypot(dx,dy),look,kit,{turn:0,time,step:0,walk:0,crouch:0});c.restore()
}
export function paintBedSleeper(c:CanvasRenderingContext2D,v:BedPose,xy:Project,look:Look,gear:Clothing,time:number){
 const {p}=drawing(c,v,xy),{l,h}=bedSpecs[v.bedding.kind],head=p(-l*.84,0,h+.09),foot=p(l*.80,0,h+.075)
 paintRestingPerson(c,head,foot,look,gear,time)
 if(v.bedding.blanket)paintBlanket(c,v,xy)
}
