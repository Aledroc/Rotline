import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {change,sceneOf,traversable,type Piece,type Position} from '../worldgen/scene.ts'
import {inShape,intersects} from '../worldgen/shape.ts'
import {between,grow} from '../worldgen/spatial.ts'
import {clear,visible,type Mob,type Point,type World} from '../sim.ts'

/** Distance to the first intersection of a forward ray and a circular silhouette. */
export function rayEntry(origin:Point,direction:Point,target:Point,radius:number):number|undefined{
 const length=Math.hypot(direction.x,direction.y)
 if(!length)return
 const ux=direction.x/length,uy=direction.y/length
 const dx=target.x-origin.x,dy=target.y-origin.y
 if(dx*dx+dy*dy<=radius*radius)return 0
 const along=dx*ux+dy*uy,side=dx*uy-dy*ux
 if(along<0||Math.abs(side)>radius)return
 return Math.max(0,along-Math.sqrt(Math.max(0,radius*radius-side*side)))
}

/** Ballistic line ignores curtains and intact glass, but stops at opaque cover. */
export function shotClear(w:World,a:Position,b:Position,projectile=false){
 if(w.geo){
  const scene=sceneOf(w)
  return !!scene&&traversable(scene,w,a,b,projectile?'projectile':'shot')
 }
 return clear(w,b,false,true)&&visible(w,a,b,true)
}

type Contact={at:number,mob?:Mob}
function firstContact(w:World,id:string,aim:Point,range:number,head:boolean,origin:Position=w.players[id]):Contact|undefined{
 const shooter=w.players[id],radius=head ? .18 : .36
 let first:Contact|undefined
 for(const mob of w.mobs){
  if(mob.hp<=0||(mob.level??0)!==(origin.level??0)||(mob.track?.deck??0)!==(origin.track?.deck??0))continue
  const at=rayEntry(origin,aim,mob,radius)
  if(at!==undefined&&at<range&&(!first||at<first.at))first={at,mob}
 }
 for(const ally of Object.values(w.players)){
  if(ally===shooter||!ally.online||ally.hp<=0||(ally.level??0)!==(origin.level??0)||(ally.track?.deck??0)!==(origin.track?.deck??0))continue
  const at=rayEntry(origin,aim,ally,radius)
  if(at!==undefined&&at<range&&(!first||at<=first.at))first={at}
 }
 return first
}

function point(origin:Position,aim:Point,distance:number):Position{
 const length=Math.hypot(aim.x,aim.y)
 return {x:origin.x+aim.x/length*distance,y:origin.y+aim.y/length*distance,level:origin.level,track:origin.track}
}

/** Read-only target query retained for callers that do not apply impacts. */
export function firstShotTarget(w:World,id:string,aim:Point,range:number,head:boolean):Mob|undefined{
 if(!Math.hypot(aim.x,aim.y))return
 const shooter=w.players[id],contact=firstContact(w,id,aim,range,head)
 return contact?.mob&&shotClear(w,shooter,point(shooter,aim,contact.at))?contact.mob:undefined
}

/** Ray/segment crossing distance; parallel and collinear grazing is not a pane hit. */
export function crossing(origin:Point,direction:Point,edge:{a:Point,b:Point}):number|undefined{
 const length=Math.hypot(direction.x,direction.y)
 if(!length)return
 const dx=direction.x/length,dy=direction.y/length,sx=edge.b.x-edge.a.x,sy=edge.b.y-edge.a.y
 const den=dx*sy-dy*sx
 if(Math.abs(den)<1e-9)return
 const x=edge.a.x-origin.x,y=edge.a.y-origin.y
 const at=(x*sy-y*sx)/den,u=(x*dy-y*dx)/den
 if(at>1e-6&&u>=-1e-9&&u<=1+1e-9)return at
}

function glassOnRay(w:World,origin:Position,aim:Point,range:number){
 const scene=sceneOf(w)
 if(!scene||!w.geo||origin.track)return []
 const end=point(origin,aim,range),area=grow(between(origin,end),.001),pieces:Piece[]=[]
 pieces.push(...scene.walls.query(area))
 if(w.geo.interiors)for(const plan of scene.index.query(area)){
  if(plan.level!==(origin.level??0))continue
  if(!inShape(origin,plan.shape)&&!inShape(end,plan.shape)&&
   !plan.walls.some(e=>e.kind!=='wall'&&intersects(origin,end,e.a,e.b)))continue
  const floor=floorOf(scene,plan)
  if(floor)pieces.push(...floor.walls)
 }
 const found=new Map<string,{piece:Piece,at:number}>()
 for(const piece of pieces){
  if(piece.level!==(origin.level??0)||piece.kind!=='window'&&piece.kind!=='glass')continue
  const state=w.geo.changes[piece.id]
  if(state?.broken||piece.kind==='window'&&state?.open)continue
  const at=crossing(origin,aim,piece)
  if(at!==undefined&&at<=range&&!found.has(piece.id))found.set(piece.id,{piece,at})
 }
 return [...found.values()].sort((a,b)=>a.at-b.at||a.piece.id.localeCompare(b.piece.id))
}

/** Find the first opaque contact on a segment known to be blocked. */
function obstacleDistance(w:World,origin:Position,aim:Point,limit:number,projectile:boolean){
 let low=0,high=limit
 for(let n=0;n<18;n++){
  const mid=(low+high)/2
  if(shotClear(w,origin,point(origin,aim,mid),projectile))low=mid
  else high=mid
 }
 return low
}

/** Mutate only panes reached before the first actor or opaque obstacle. */
export function traceShot(w:World,id:string,aim:Point,range:number,head:boolean,origin:Position=w.players[id],projectile=false){
 if(!Math.hypot(aim.x,aim.y))return {target:undefined as Mob|undefined,multiplier:1,stopped:true,distance:0}
 const contact=firstContact(w,id,aim,range,head,origin),limit=contact?.at??range
 let multiplier=1
 for(const {piece,at} of glassOnRay(w,origin,aim,limit)){
  const hit=point(origin,aim,at)
  if(!shotClear(w,origin,hit,projectile))return {target:undefined as Mob|undefined,multiplier,stopped:true,distance:projectile?obstacleDistance(w,origin,aim,at,true):at}
  change(w,piece.id,{open:true,broken:true})
  emit(w,{...hit,t:w.t,type:'glass',radius:32})
  multiplier*=.75
 }
 const unobstructed=shotClear(w,origin,point(origin,aim,limit),projectile)
 return {target:unobstructed?contact?.mob:undefined,multiplier,stopped:!unobstructed||!!contact,distance:!unobstructed&&projectile?obstacleDistance(w,origin,aim,limit,true):limit}
}
