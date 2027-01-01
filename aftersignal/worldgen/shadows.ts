import {signedArea,type Pair,type Ring,type Shape} from './shape.ts'
import type {XY} from './spatial.ts'
import type {SolarSample} from './solar.ts'

/** One shared, bounded visual-only sun in world metres. North is +Y.
 * Ten game-minute steps amortize static ground redraws; no server work. */
export function groundSun(tick:number,precip:number,sun?:SolarSample){
 if(sun){const wet=Math.round(Math.max(0,Math.min(1,precip))*4)/4,h=Math.max(0,sun.sinAltitude)
  // Geometric cast opposite the sun, with the established render-distance
  // ceiling and precipitation softening. No fictitious cast below horizon.
  const length=h>0?Math.min(1.55,Math.sqrt(Math.max(0,1-h*h))/Math.max(.05,h)):0
  return {x:sun.shadowX*length,y:sun.shadowY*length,alpha:.24*Math.min(1,h*3.1)*(1-wet*.65),key:'solar/'+sun.key+'/'+wet}
 }
 const minute=Math.floor(((1100+Math.floor(Math.max(0,tick)/50))%1440)/10)*10
 const phase=Math.max(0,Math.min(1,(minute-300)/900))
 const altitude=Math.sin(Math.PI*phase)
 const angle=-Math.PI*.5+Math.PI*phase
 const length=Math.min(1.55,Math.max(.22,1.15*(1-altitude)/Math.max(.25,altitude)+.22))
 const wet=Math.round(Math.max(0,Math.min(1,precip))*4)/4
 const alpha=.24*Math.min(1,altitude*3.1)*(1-wet*.65)
 return {x:Math.sin(angle)*length,y:Math.cos(angle)*length,alpha,key:minute+'/'+wet}
}
export type GroundSun=ReturnType<typeof groundSun>
export function shadowOffset(sun:GroundSun,height:number):XY{return {x:sun.x*height,y:sun.y*height}}
/** Sweep a footprint along the cast direction. Exterior and swept side
 * quads have the same winding; courtyard holes retain the opposite winding. */
export function sweptShadow(shape:Shape,offset:XY):Ring[]{
 const moved:Shape=shape.map(r=>r.map(([x,y])=>[x+offset.x,y+offset.y]))
 const out:Ring[]=[]
 const add=(ring:Ring,positive=true)=>out.push((signedArea(ring)>0)===positive?ring:ring.slice().reverse())
 for(let i=0;i<shape.length;i++){add(shape[i],i===0);add(moved[i],i===0)}
 for(const ring of shape)for(let i=0;i<ring.length;i++){
  const a=ring[i],b=ring[(i+1)%ring.length],q:Ring=[a,b,[b[0]+offset.x,b[1]+offset.y],[a[0]+offset.x,a[1]+offset.y]]
  if(Math.abs(signedArea(q))>.00001)add(q)
 }
 return out
}
export function appendShadow(c:CanvasRenderingContext2D,rings:Ring[],project:(x:number,y:number)=>number[]){
 for(const ring of rings){
  if(!ring.length)continue
  ring.forEach((v,i)=>{const [x,y]=project(...v);if(i)c.lineTo(x,y);else c.moveTo(x,y)})
  c.closePath()
 }
}
export function canopyShadow(p:XY,height:number,radius:number,sun:GroundSun,pine=false):Ring[]{
 const d=shadowOffset(sun,height*.79),angle=Math.atan2(d.y,d.x),u=Math.cos(angle),v=Math.sin(angle)
 const trunk:Ring=[[p.x-v*.13,p.y+u*.13],[p.x+v*.13,p.y-u*.13],[p.x+d.x+v*.13,p.y+d.y-u*.13],[p.x+d.x-v*.13,p.y+d.y+u*.13]]
 // Conifer silhouettes taper toward their projected apex. A long late-day
 // pine cast is not an oval with a stick attached.
 if(pine&&Math.hypot(d.x,d.y)>radius*1.35){
  const reach=height*Math.hypot(sun.x,sun.y),q=(a:number,b:number):Pair=>[p.x+u*a*reach-v*b*radius,p.y+v*a*reach+u*b*radius]
  const crown:Ring=[q(.29,-.73),q(.37,-.92),q(.41,-.49),q(.54,-.74),q(.57,-.37),q(.73,-.49),q(1,0),q(.73,.49),q(.57,.37),q(.54,.74),q(.41,.49),q(.37,.92),q(.29,.73)]
  return [signedArea(trunk)>0?trunk:trunk.reverse(),signedArea(crown)>0?crown:crown.reverse()]
 }
 const crown:Ring=Array.from({length:12},(_,i):Pair=>{
  const a=i/12*Math.PI*2,lobes=pine?1:1+.08*Math.sin(a*5),x=Math.cos(a)*radius*lobes*(1+Math.min(.4,Math.hypot(sun.x,sun.y)*.25)),y=Math.sin(a)*radius*lobes*.78
  return [p.x+d.x+x*u-y*v,p.y+d.y+x*v+y*u]
 })
 return [signedArea(trunk)>0?trunk:trunk.reverse(),crown]
}
