import type {Mob,World,Point} from '../sim.ts'
import {sceneOf,traversable} from '../worldgen/scene.ts'

const cell=1,near=.72,near2=near*near,bucketBudget=8,closestBudget=2,maxSide=.95
interface Body{mob:Mob,x:number,y:number,level:number,order:number}
export type CrowdGrid={cells:Map<string,Body[]>,bodies:Map<Mob,Body>}
const key=(x:number,y:number,level:number)=>level+':'+x+','+y

/** Fixed positions for this one ordinary movement pass. Do not index raised
 * lane actors, dead bodies, or different floors into the same neighborhood.
 * No persisted fields and never a pairwise whole-population scan. */
export function crowdGrid(mobs:readonly Mob[]):CrowdGrid{
 const cells=new Map<string,Body[]>(),bodies=new Map<Mob,Body>()
 for(let order=0;order<mobs.length;order++){
  const mob=mobs[order]
  if(mob.hp<=0||mob.track||!Number.isFinite(mob.x+mob.y))continue
  const body={mob,x:mob.x,y:mob.y,level:mob.level??0,order}
  bodies.set(mob,body)
  const k=key(Math.floor(body.x/cell),Math.floor(body.y/cell),body.level),slot=cells.get(k)
  if(slot)slot.push(body);else cells.set(k,[body])
 }
 return {cells,bodies}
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
