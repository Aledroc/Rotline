import type {Mob,Point,World} from '../sim.ts'
import {visible} from '../sim.ts'

/** Distance to the first intersection of a forward ray and a circular silhouette. */
export function rayEntry(origin:Point,direction:Point,target:Point,radius:number):number|undefined{
 const length=Math.hypot(direction.x,direction.y)
 if(!length)return
 const ux=direction.x/length,uy=direction.y/length
 const dx=target.x-origin.x,dy=target.y-origin.y
 const along=dx*ux+dy*uy,side=dx*uy-dy*ux
 if(along<0||Math.abs(side)>radius)return
 const entry=along-Math.sqrt(Math.max(0,radius*radius-side*side))
 return Math.max(0,entry)
}

/** A friendly survivor stops a shot, including when their silhouette overlaps a target. */
export function firstShotTarget(w:World,id:string,aim:Point,range:number,head:boolean):Mob|undefined{
 const shooter=w.players[id],radius=head ? .18 : .36
 let first=range,hit:Mob|undefined
 for(const mob of w.mobs){
  if(mob.hp<=0)continue
  const entry=rayEntry(shooter,aim,mob,radius)
  if(entry!==undefined&&entry<first&&visible(w,shooter,mob)){first=entry;hit=mob}
 }
 if(!hit)return
 for(const ally of Object.values(w.players)){
  if(ally===shooter||!ally.online||ally.hp<=0)continue
  const entry=rayEntry(shooter,aim,ally,radius)
  if(entry!==undefined&&entry<=first&&visible(w,shooter,ally))return
 }
 return hit
}
