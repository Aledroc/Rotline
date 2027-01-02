import type {Mob,World,Point} from '../sim.ts'
import {onMap,sceneOf,traversable} from '../worldgen/scene.ts'
import {nextSurface,trackedLane} from '../worldgen/transport.ts'

const cell=1,near=.72,near2=near*near,bucketBudget=8,closestBudget=2,maxSide=.95
interface Body{mob:Mob,x:number,y:number,level:number,order:number}
interface DeckBody extends Body{lane:string,deck:number,yaw?:number}
interface DeckGrid{cells:Map<string,DeckBody[]>,bodies:Map<Mob,DeckBody>}
export type CrowdGrid={cells:Map<string,Body[]>,bodies:Map<Mob,Body>,deck?:DeckGrid}
const key=(x:number,y:number,level:number)=>level+':'+x+','+y
const deckKey=(lane:string,deck:number,x:number,y:number)=>lane+'\0'+deck+':'+x+','+y

/** Fixed positions for this movement pass. Raised lanes use a separate exact
 * lane/deck neighborhood, never an XY-only neighbor on another deck/ground.
 * Ground membership/order stay identical. No persisted fields/global pairs. */
export function crowdGrid(mobs:readonly Mob[]):CrowdGrid{
 const cells=new Map<string,Body[]>(),bodies=new Map<Mob,Body>();let deck:DeckGrid|undefined
 for(let order=0;order<mobs.length;order++){
  const mob=mobs[order]
  if(mob.hp<=0||!Number.isFinite(mob.x+mob.y))continue
  if(mob.track){
   deck??={cells:new Map(),bodies:new Map()}
   const body:DeckBody={mob,x:mob.x,y:mob.y,level:mob.level??0,order,lane:mob.track.lane,deck:mob.track.deck,yaw:mob.sight?.yaw}
   deck.bodies.set(mob,body)
   const k=deckKey(body.lane,body.deck,Math.floor(body.x/cell),Math.floor(body.y/cell)),slot=deck.cells.get(k);if(slot)slot.push(body);else deck.cells.set(k,[body]);continue
  }
  const body={mob,x:mob.x,y:mob.y,level:mob.level??0,order}
  bodies.set(mob,body)
  const k=key(Math.floor(body.x/cell),Math.floor(body.y/cell),body.level),slot=cells.get(k)
  if(slot)slot.push(body);else cells.set(k,[body])
 }
 return deck?{cells,bodies,deck}:{cells,bodies}
}

/** Soft lateral separation: maintain the existing route's forward component,
 * never block a narrow crossing with a second collision solver. At most eight
 * candidates per local bucket and the two nearest exact geometry checks.
 * If the alternate segment is obstructed, return the original heading by
 * identity; the normal locomotion kernel remains the only position commit. */
export function crowdHeading(w:World,index:CrowdGrid,m:Mob,heading:Point):Point{
 const me=index.bodies.get(m),length=Math.hypot(heading.x,heading.y)
 if(!me||m.track||(m.level??0)!==me.level||length<.2)return heading
 const minX=Math.floor((me.x-near)/cell),maxX=Math.floor((me.x+near)/cell),minY=Math.floor((me.y-near)/cell),maxY=Math.floor((me.y+near)/cell)
 let a:Body|undefined,b:Body|undefined,ad=near2,bd=near2
 for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++){
  const members=index.cells.get(key(x,y,me.level));if(!members)continue
  const count:number=Math.min(bucketBudget,members.length),start:number=members.length>count?me.order%members.length:0
  for(let i=0;i<count;i++){
   const other:Body=members[(start+i)%members.length]
   if(other===me||other.mob.hp<=0)continue
   const dx=me.x-other.x,dy=me.y-other.y,sq=dx*dx+dy*dy
   if(sq<ad){b=a;bd=ad;a=other;ad=sq}
   else if(sq<bd){b=other;bd=sq}
  }
 }
 if(!a)return heading
 const scene=sceneOf(w);if(!scene)return heading
 const hx=heading.x/length,hy=heading.y/length,nx=-hy,ny=hx
 let side=0,weight=0
 const include=(other:Body|undefined,sq:number)=>{
  if(!other)return
  // Do not exert imaginary pressure through a closed door, wall or partition.
  if(!traversable(scene,w,m,{x:other.x,y:other.y,level:me.level},'hand'))return
  const distance=Math.sqrt(sq),amount=1-distance/near
  const dx=me.x-other.x,dy=me.y-other.y
  let lateral=distance>.025?(dx*nx+dy*ny)/distance:me.order<other.order?-1:1
  if(Math.abs(lateral)<.16)lateral=(me.order%2?1:-1)*.6
  side+=amount*lateral;weight=Math.max(weight,amount)
 }
 include(a,ad);include(b,bd)
 if(weight<=0)return heading
 if(Math.abs(side)<.035)side=(me.order%2?1:-1)*weight*.45
 const bias=Math.max(-maxSide,Math.min(maxSide,side*1.3))
 const vx=hx+nx*bias,vy=hy+ny*bias,unit=Math.hypot(vx,vy)
 const probe=Math.min(.48,length),point={x:m.x+vx/unit*probe,y:m.y+vy/unit*probe,level:me.level}
 // No change if a wall, furniture or narrow opening would reject the extra
 // lateral space. Never alter the actual same-floor collision/portal rules.
 return traversable(scene,w,m,point)?{x:vx,y:vy}:heading
}

/** A small steering-only exception for already validated foot-bridge routes.
 * No entry/exit steering, hard collision, target/route edits or granted track.
 * Longitudinal following slows only a real same-lane, same-direction front
 * neighbor; even an exact tie retains >=55% of native pace. */
export function crowdDeckSpacing(w:World,index:CrowdGrid,m:Mob,heading:Point):{heading:Point,speed:number}|undefined{
 const me=index.deck?.bodies.get(m),track=m.track,length=Math.hypot(heading.x,heading.y)
 if(!me||!track||m.hp<=0||me.level!==0||(m.level??0)!==0||me.lane!==track.lane||me.deck!==track.deck||!Number.isFinite(length)||length<.2)return
 const scene=sceneOf(w);if(!scene)return
 const lane=trackedLane(scene,m)
 if(!lane||!lane.bridge||!lane.foot||lane.vehicle||!Number.isFinite(lane.width)||lane.width<1.5||lane.link||w.geo?.blocked.includes(lane.id)||w.geo?.blocked.includes(lane.way))return
 const dx=lane.b.x-lane.a.x,dy=lane.b.y-lane.a.y,l=Math.hypot(dx,dy)
 if(!Number.isFinite(l)||l<=2.2)return
 const ux=dx/l,uy=dy/l,nx=-uy,ny=ux
 const along=(x:number,y:number)=>(x-lane.a.x)*ux+(y-lane.a.y)*uy
 const cross=(x:number,y:number)=>(x-lane.a.x)*nx+(y-lane.a.y)*ny
 const at=along(m.x,m.y),side=cross(m.x,m.y),limit=Math.min(.34,lane.width/2-.32-.06)
 // Keep connector/ramp/turn transitions on the exact native guidance.
 const forward=(heading.x*ux+heading.y*uy)/length
 if(at<1.1||at>l-1.1||Math.abs(side)>lane.width/2-.32+1e-6||limit<=0||Math.abs(forward)<.75)return
 const ox=Math.sign(forward)*ux,oy=Math.sign(forward)*uy
 let a:DeckBody|undefined,b:DeckBody|undefined,ad=near2,bd=near2
 for(let x=Math.floor((me.x-near)/cell);x<=Math.floor((me.x+near)/cell);x++)for(let y=Math.floor((me.y-near)/cell);y<=Math.floor((me.y+near)/cell);y++){
  const members=index.deck!.cells.get(deckKey(me.lane,me.deck,x,y));if(!members)continue
  const count:number=Math.min(bucketBudget,members.length),start:number=members.length>count?me.order%members.length:0
  for(let i=0;i<count;i++){
   const other:DeckBody=members[(start+i)%members.length],body:Mob=other.mob
   if(other===me||body.hp<=0||body.track?.lane!==me.lane||body.track.deck!==me.deck||(body.level??0)!==0)continue
   const dd=(me.x-other.x)**2+(me.y-other.y)**2
   if(dd<ad){b=a;bd=ad;a=other;ad=dd}
   else if(dd<bd){b=other;bd=dd}
  }
 }
 if(!a)return
 let weight=0,lateral=0,speed=1
 const include=(other:DeckBody|undefined,dd:number)=>{
  if(!other||trackedLane(scene,other.mob)!==lane)return
  const otherAt=along(other.x,other.y),otherSide=cross(other.x,other.y)
  if(otherAt<1.1||otherAt>l-1.1||Math.abs(otherSide)>lane.width/2-.32+1e-6)return
  const delta=side-otherSide,sign=Math.abs(delta)>.045?Math.sign(delta):me.order%2===0?-1:1,amount=1-Math.sqrt(dd)/near
  lateral+=amount*sign;weight+=amount
  const ahead=(other.x-me.x)*ox+(other.y-me.y)*oy,yaw=other.yaw
  if(typeof yaw==='number'&&Number.isFinite(yaw)&&Math.cos(yaw)*ox+Math.sin(yaw)*oy>=.70&&Math.abs(delta)<.36&&ahead>=-.015&&ahead<.68&&(ahead>.015||me.order>other.order))
   speed=Math.min(speed,.55+.45*Math.max(0,ahead/.68))
 }
 include(a,ad);include(b,bd)
 if(weight<=0)return
 const wanted=(Math.abs(lateral)>.035?Math.sign(lateral):me.order%2===0?-1:1)*limit
 const bias=Math.max(-.72,Math.min(.72,(wanted-side)*2.8)),vx=ox+nx*bias,vy=oy+ny*bias,unit=Math.hypot(vx,vy)
 const probe={x:m.x+vx/unit*.24,y:m.y+vy/unit*.24,level:0}
 const next=nextSurface(scene,w,m,probe)
 // If even this conservative short probe is not on the same physical
 // lane, use the unmodified navigator and native pace. The real moveInScene
 // still owns each .05s position, actor/vehicle collision and rail.
 if(next?.lane!==track.lane||next.deck!==track.deck||!onMap(scene,probe,.41))return
 return {heading:{x:vx,y:vy},speed}
}
