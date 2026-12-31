import {tentB,tentHeight,tentL,tentPoint,type TentPose} from './tent-shape.ts'
/** Original two-person ridge tent, measured footprint matches shelter.
 * The open entrance and thin roof fade only when the local hero is inside. */
export function paintTent(c:CanvasRenderingContext2D,v:TentPose,xy:(x:number,y:number,h?:number)=>number[],inside:boolean){
 type Point=number[]
 const p=(x:number,y:number,z=0)=>{const q=tentPoint(v,x,y);return xy(q.x,q.y,z)}
 const l=tentL,b=tentB,h=tentHeight,edge=.10
 const a=p(-l,-b),d=p(-l,b),e=p(l,-b),f=p(l,b),r=p(-l,0,h),s=p(l,0,h)
 const poly=(pts:Point[],fill:string,stroke='#303b2b')=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=1.05;c.stroke()}
 const line=(q:Point[],color:string,w=1)=>{c.beginPath();q.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=w;c.stroke()}
 c.save()
 poly([p(-l-.09,-b-.08),p(l+.08,-b-.08),p(l+.10,b+.08),p(-l-.08,b+.08)],'#1a292d55','#243b2b66')
 poly([a,e,f,d],'#736c4c','#3e4535')
 poly([p(-l+.1,-b+.1,.015),p(l-.1,-b+.1,.015),p(l-.1,b-.1,.015),p(-l+.1,b-.1,.015)],'#59674e','#45513e')
 // Four corners, ropes and ridge are original game-native vector lines.
 for(const [x,y] of [[-l,-b],[-l,b],[l,-b],[l,b]]){
  const stake=p(x,y,.04),corner=p(x-Math.sign(x)*.06,y-Math.sign(y)*.06,.085);line([stake,corner],'#b6ac80',.8)
  line([p(x*.99,y*.99,.005),p(x*.90,y*.93,.11)],'#4c4c3b',1.2)
 }
 const faces=[{pts:[a,e,s,r],depth:(a[1]+e[1])*.5,fill:'#b49360',end:false},{pts:[d,f,s,r],depth:(d[1]+f[1])*.5,fill:'#8f784e',end:false},
  {pts:[a,d,r],depth:(a[1]+d[1])*.5,fill:'#69694f',end:false},{pts:[e,f,s],depth:(e[1]+f[1])*.5,fill:'#a68b5c',end:true}].sort((x,y)=>x.depth-y.depth)
 c.globalAlpha=inside?.22:1
 for(const face of faces){
  poly(face.pts,face.fill)
  if(face.end){
   // Open canvas front. The flap itself does not block traversal.
   poly([p(l+.005,-b*.51,.025),p(l+.005,b*.51,.025),p(l+.005,0,h*.77)],'#293d31','#394732')
   poly([p(l+.01,-b*.52,.025),p(l+.01,-b*.20,h*.22),p(l+.01,0,h*.77)],'#bda775','#6e7053')
  }
 }
 for(const y of [-b,b]){
  line([p(-l,y,edge),p(l,y,edge)],'#c5b17e',1.1)
  for(const x of [-l+.49,0,l-.48])line([p(x,0,h),p(x,y*.94,.09)],'#71654699',.75)
 }
 line([r,s],'#c8b889',1.6)
 c.restore()
}
