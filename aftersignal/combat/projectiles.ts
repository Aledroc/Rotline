import {practice} from '../characters/growth.ts'
import {identifyMob} from '../characters/defence.ts'
import {hitBody,type HitZone} from '../infected/body.ts'
import {releaseStock} from '../infected/origin.ts'
import {populationDeath} from '../infected/population.ts'
import {followTurned} from '../survival/lifecycle.ts'
import type {Position} from '../worldgen/scene.ts'
import type {Point,World} from '../sim.ts'
import {traceShot} from './raycast.ts'

export type Projectile=Position & {owner:string,dx:number,dy:number,speed:number,damage:number,range:number,traveled:number,multiplier:number,zone:HitZone,head:boolean,kind:'arrow'|'bolt'}

/** Speeds are provisional: the GDD requires flight, but does not specify metres per second. */
export function launchProjectile(w:World,id:string,aim:Point,kind:'arrow'|'bolt',damage:number,range:number,head:boolean,zone:HitZone){
 const p=w.players[id],length=Math.hypot(aim.x,aim.y)
 if(!length)return
 w.projectiles.push({x:p.x,y:p.y,level:p.level,track:p.track,owner:id,dx:aim.x/length,dy:aim.y/length,
  speed:kind==='arrow'?30:45,damage,range,traveled:0,multiplier:1,head,zone,kind})
}

/** Resolve the entire segment each server tick; no endpoint-only collision checks. */
export function advanceProjectiles(w:World){
 const flying:Projectile[]=[]
 for(const p of w.projectiles){
  if(!w.players[p.owner])continue
  const step=Math.min(p.speed/20,p.range*3-p.traveled)
  if(step<=0)continue
  const shot=traceShot(w,p.owner,{x:p.dx,y:p.dy},step,p.head,p,true)
  p.multiplier*=shot.multiplier
  if(shot.target){
   const z=shot.target,d=p.traveled+shot.distance
   const falloff=d<=p.range?1:d<=2*p.range?1-.45*(d-p.range)/p.range:.35
   practice(w,p.owner,{skill:'shooting',op:'hit',object:identifyMob(w,z),source:'Попадание'})
   hitBody(w,z,p.damage*falloff*p.multiplier,p.zone)
   if(z.hp<=0){releaseStock(w,z);populationDeath(w,z);w.mobs=w.mobs.filter(m=>m!==z)}
   if(z.remains)followTurned(w)
  }
  if(shot.stopped)continue
  p.x+=p.dx*step;p.y+=p.dy*step;p.traveled+=step
  if(p.traveled<p.range*3)flying.push(p)
 }
 w.projectiles=flying
}
