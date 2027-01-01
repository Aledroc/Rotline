/** Local, finite ground-contact presentation. All positions are authoritative
 * vehicle observations in world metres. No persistent decals, texture nodes,
 * gameplay, network or server state. */
import type {SteeringPose,vehicleSteering} from './vehicle-steering-art.ts'
import type {XY,Bounds} from './spatial.ts'
export type TyreContact={axle:number,side:number,width:number}
export type TreadPose=SteeringPose & {tyre:TyreContact}
export type TreadSurface='wet'|'mud'|'dust'|'snow'
export type SurfaceAt=(point:XY)=>TreadSurface|undefined
export type TreadMark={a:XY,b:XY,width:number,style:TreadSurface,tick:number}
export const treadCapacity=512 // two contact strips per emission, at most 256 pairs
export const treadLife={wet:160,mud:360,dust:240,snow:480} as const
const styles=['wet','mud','dust','snow'] as const,colours=['#263131','#504336','#3d493a','#657a7e'] as const
const strength=[.40,.63,.36,.53] as const
const stride=.42,maxStride=1.35
const gap=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y)
export function rearContact(p:TreadPose,side:-1|1):XY{
 const {axle,side:width}=p.tyre,s=Math.sin(p.yaw),c=Math.cos(p.yaw),v=side*width
 return {x:p.x+axle*c-v*s,y:p.y+axle*s+v*c}
}
type Anchor={pose:TreadPose,tick:number,metres:number}
type GroundMatrix=readonly [number,number,number,number,number,number]
export function vehicleTreads(){
 const anchors=new Map<string,Anchor>(),ring:Array<TreadMark|undefined>=new Array(treadCapacity)
 // Reused buckets are refreshed on the confirmed snapshot tick, never per
 // render frame. One fill per active style/fade band, not one node per mark.
 const buckets=Array.from({length:styles.length*4},()=>[] as TreadMark[])
 let cursor=0,lastTick=-1,live=0,dirty=false,nextChange=Infinity
 function reset(){anchors.clear();ring.fill(undefined);for(const b of buckets)b.length=0;cursor=0;lastTick=-1;live=0;dirty=false;nextChange=Infinity}
 function add(mark:TreadMark){ring[cursor]=mark;cursor=(cursor+1)%treadCapacity;dirty=true}
 function group(tick:number){
  if(!dirty&&tick<nextChange)return
  dirty=false;nextChange=Infinity
  for(const b of buckets)b.length=0
  live=0
  for(let i=0;i<ring.length;i++){
   const m=ring[i];if(!m)continue
   const age=tick-m.tick,life=treadLife[m.style]
   if(age<0||age>=life){ring[i]=undefined;continue}
   const band=Math.min(3,Math.floor(age/life*4));buckets[styles.indexOf(m.style)*4+band].push(m);live++;nextChange=Math.min(nextChange,m.tick+Math.ceil((band+1)*life/4))
  }
 }
 function sample(a:TreadPose,b:TreadPose,tick:number,surface:SurfaceAt){
  // Only short, confirmed ground segments. Endpoints and the actual
  // midpoint at each tyre must agree on substrate; no marks across water,
  // building edges or from a skipped sample/teleport.
  for(const side of [-1,1] as const){
   const from=rearContact(a,side),to=rearContact(b,side),m=gap(from,to)
   if(m<.13||m>maxStride*1.6)continue
   const mid={x:(from.x+to.x)/2,y:(from.y+to.y)/2},kind=surface(mid)
   if(!kind||surface(from)!==kind||surface(to)!==kind)continue
   add({a:from,b:to,width:Math.max(.09,Math.min(.27,b.tyre.width)),style:kind,tick})
  }
 }
 return {
  update(steering:ReturnType<typeof vehicleSteering>,poses:readonly TreadPose[],tick:number,surface:SurfaceAt){
   if(tick<lastTick)reset()
   if(tick===lastTick){steering.observe(poses,tick);return}
   lastTick=tick
   steering.observe(poses,tick,(p,old,travel)=>{
    if(p.level!==0||p.deck!==0||!p.driver){anchors.delete(p.key);return}
    const anchor=anchors.get(p.key)
    if(!anchor||!old||anchor.tick!==old.tick||!travel){anchors.set(p.key,{pose:p,tick,metres:0});return}
    anchor.metres+=travel.metres;anchor.tick=tick
    if(anchor.metres>=stride){if(anchor.metres<=maxStride)sample(anchor.pose,p,tick,surface);anchor.pose=p;anchor.metres=0}
   })
   for(const [key,a] of anchors)if(a.tick!==tick)anchors.delete(key)
   group(tick)
  },
  /** Paint after the cached ground, beneath structures, actors and vehicles. */
  paint(c:CanvasRenderingContext2D,matrix:GroundMatrix,area:Bounds){
   if(!live)return
   c.save();c.transform(...matrix)
   for(let i=0;i<buckets.length;i++){
    const rows=buckets[i];if(!rows.length)continue
    const style=Math.floor(i/4),fade=i%4;c.globalAlpha=strength[style]*[1,.74,.46,.20][fade];c.fillStyle=colours[style];c.beginPath()
    for(const m of rows){
     const {a,b,width}=m;if(Math.max(a.x,b.x)<area.left||Math.min(a.x,b.x)>area.right||Math.max(a.y,b.y)<area.bottom||Math.min(a.y,b.y)>area.top)continue
     const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,nx=-uy*width*.5,ny=ux*width*.5
     // Short staggered contact rectangles with natural gaps. The strip
     // width is the native tyre's actual width, not a fake skid or ellipse.
     const count=Math.max(2,Math.min(7,Math.round(len/.12)))
     for(let j=0;j<count;j++){
      const at=(j+.13)/count,along=.68/count,x=a.x+dx*at,y=a.y+dy*at,ex=dx*along,ey=dy*along,slant=width*.18*(j%2?1:-1)
      c.moveTo(x+nx+ux*slant,y+ny+uy*slant);c.lineTo(x-nx-ux*slant,y-ny-uy*slant);c.lineTo(x+ex-nx-ux*slant,y+ey-ny-uy*slant);c.lineTo(x+ex+nx+ux*slant,y+ey+ny+uy*slant);c.closePath()
     }
    }
    c.fill()
   }
   c.restore()
  },
  suspend(tick:number){if(tick<lastTick)reset();anchors.clear();lastTick=tick;group(tick)},
  size:()=>live,
  /** Diagnostic snapshot only; production drawing reads reused buckets. */
  inspect:()=>buckets.flat(),
  reset
 }
}
