/** Visual ambience from the authoritative solar sample. Geometry, existing
 * light sources, battery and legacy clock remain unchanged. */
import type {SolarSample} from './solar.ts'
export function ambientDarkness(tick:number,precip=0,sun?:SolarSample){
 const minutes=(1100+Math.floor(Math.max(0,tick)/50))%1440
 const smooth=(x:number)=>{const a=Math.max(0,Math.min(1,x));return a*a*(3-2*a)}
 const day=sun?smooth((sun.altitude+6)/12):smooth((minutes-300)/150)*(1-smooth((minutes-1080)/180))
 return Math.min(.60,.54*(1-day)+.055*Math.max(0,Math.min(1,precip))*day)
}
type Clip=(ctx:CanvasRenderingContext2D)=>void
type Light={x:number,y:number,radius:number,clip?:Clip}
type LitRoom={clip:Clip}
export type Beam={origin:number[],ends:number[][],far:number[],strength:number}
export type TorchBeam={origin:number[],ends:number[][],centreAngle:number,angles:readonly {angle:number,alpha:number}[],basis:readonly [number,number,number,number,number,number],range:number,clip?:Clip}
/** One bounded scratch mask for the actual local fan. Angular core/soft
 * edge and world-metre distance falloff multiply, rather than drawing a
 * hard triangle or a circular halo. Existing vehicle beams are unchanged. */
function makeTorchMask(){
 let image:HTMLCanvasElement|undefined
 return (g:CanvasRenderingContext2D,b:TorchBeam)=>{
  if(b.ends.length<2)return
  const pts=[b.origin,...b.ends],left=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[0])))-2),top=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[1])))-2),right=Math.min(g.canvas.width,Math.ceil(Math.max(...pts.map(p=>p[0])))+2),bottom=Math.min(g.canvas.height,Math.ceil(Math.max(...pts.map(p=>p[1])))+2),width=right-left,height=bottom-top
  if(width<=0||height<=0||width*height>1500000)return
  // Reuse a quantized local scratch buffer instead of resizing per camera
  // pixel. Crop the actual used extent; never retain >1.5M pixels.
  image??=document.createElement('canvas');if(image.width<width||image.height<height){
   let x=Math.max(image.width,Math.ceil(width/32)*32),y=Math.max(image.height,Math.ceil(height/32)*32)
   if(x*y>1500000){x=width;y=height}image.width=x;image.height=y
  }
  const c=image.getContext('2d');if(!c||typeof c.createConicGradient!=='function')return
  c.save();c.resetTransform();c.globalAlpha=1;c.globalCompositeOperation='source-over';c.clearRect(0,0,width,height);c.translate(-left,-top);c.beginPath();c.moveTo(b.origin[0],b.origin[1]);for(const q of b.ends)c.lineTo(q[0],q[1]);c.closePath();c.clip();b.clip?.(c)
  const angular=c.createConicGradient(b.centreAngle-Math.PI,b.origin[0],b.origin[1]);angular.addColorStop(0,'#ffffff00');for(const a of b.angles)angular.addColorStop(Math.max(0,Math.min(1,.5+a.angle/(2*Math.PI))),`rgba(255,255,255,${a.alpha})`);angular.addColorStop(1,'#ffffff00');c.fillStyle=angular;c.fillRect(left,top,width,height)
  c.globalCompositeOperation='destination-in';const [a,d,e,f,x,y]=b.basis;c.setTransform(a,d,e,f,x-left,y-top);const r=b.range,falloff=c.createRadialGradient(0,0,0,0,0,r);falloff.addColorStop(0,'#ffffffdf');falloff.addColorStop(.24,'#fffffff2');falloff.addColorStop(.55,'#ffffffbc');falloff.addColorStop(.80,'#ffffff60');falloff.addColorStop(1,'#ffffff00');c.fillStyle=falloff;c.fillRect(-r,-r,r*2,r*2);c.restore();g.drawImage(image,0,0,width,height,left,top,width,height)
 }
}
export function makeAmbientLight(){
 let mask:HTMLCanvasElement|undefined;const torchMask=makeTorchMask()
 return (c:CanvasRenderingContext2D,tick:number,precip:number,light?:Light,room?:LitRoom,beams:readonly Beam[]=[],sun?:SolarSample,torch?:TorchBeam)=>{
  const opacity=ambientDarkness(tick,precip,sun)
  if(opacity<.004)return
  const {width,height}=c.canvas,tone='rgba(10,21,39,'+opacity.toFixed(3)+')'
  if(!light&&!room&&!beams.length&&!torch){c.save();c.fillStyle=tone;c.fillRect(0,0,width,height);c.restore();return}
  mask??=document.createElement('canvas')
  if(mask.width!==width||mask.height!==height){mask.width=width;mask.height=height}
  const g=mask.getContext('2d');if(!g)return
  g.clearRect(0,0,width,height);g.fillStyle=tone;g.fillRect(0,0,width,height)
  g.save();g.globalCompositeOperation='destination-out'
  if(room){g.save();room.clip(g);g.fillStyle='#ffffff88';g.fillRect(0,0,width,height);g.restore()}
  if(light){
   g.save();light.clip?.(g);g.translate(light.x,light.y);g.scale(1,.63)
   const r=light.radius,falloff=g.createRadialGradient(0,0,0,0,0,r)
   falloff.addColorStop(0,'#fffffff2');falloff.addColorStop(.36,'#ffffffcd');falloff.addColorStop(.72,'#ffffff64');falloff.addColorStop(1,'#ffffff00')
   g.fillStyle=falloff;g.fillRect(-r,-r,r*2,r*2);g.restore()
  }
  // Actual forward headlight fan in projected world coordinates. Remove
  // darkness only inside the authoritative visual wall-clipped footprint.
  for(const b of beams){if(b.ends.length<2)continue;g.save();g.beginPath();g.moveTo(b.origin[0],b.origin[1]);for(const q of b.ends)g.lineTo(q[0],q[1]);g.closePath();g.clip();const falloff=g.createLinearGradient(b.origin[0],b.origin[1],b.far[0],b.far[1]);falloff.addColorStop(0,'rgba(255,255,255,'+(.78*b.strength)+')');falloff.addColorStop(.36,'rgba(255,255,255,'+(.92*b.strength)+')');falloff.addColorStop(.72,'rgba(255,255,255,'+(.46*b.strength)+')');falloff.addColorStop(1,'#ffffff00');g.fillStyle=falloff;g.fillRect(0,0,width,height);g.restore()}
  if(torch)torchMask(g,torch)
  g.restore();c.drawImage(mask,0,0)
 }
}
