import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {planAt,traversable,type Position} from '../worldgen/scene.ts'
import {cellId,distance,interest} from '../worldgen/spatial.ts'
import {readyActor} from '../inventory/state.ts'
import {livingViewCone,inLivingView} from '../infected/view-cone.ts'
import type {PopulationGroup} from '../infected/population.ts'
/** Existing real training geography. Prepare one reserved pending member,
 * no new building/terrain, no body or stock until actual native activation. */
export function populationFootActivationFixture(ids:[string,string]){
 const scene=buildScene('training'),world=district('training',scene);world.mobs=[]
 const directions=[{key:'d',away:'a',x:1,y:1},{key:'s',away:'w',x:1,y:-1},{key:'a',away:'d',x:-1,y:-1},{key:'w',away:'s',x:-1,y:1}]
 const origins=[{x:608,y:352},{x:352,y:352},{x:224,y:352},{x:672,y:352},{x:544,y:352},{x:352,y:480},{x:640,y:640},{x:480,y:480}]
 type Route={point:{x:number,y:number,level:number},near:{x:number,y:number,level:number},far:{x:number,y:number,level:number},dir:typeof directions[number],yaw:number}
 let route:Route|undefined
 const outside=(q:Position)=>clear(world,q)&&!planAt(scene,q)
 for(const c of origins){
  const point={...c,level:0};if(!outside(point))continue
  for(const dir of directions){
   const n=Math.hypot(dir.x,dir.y),at=(d:number)=>({x:c.x-dir.x/n*d,y:c.y-dir.y/n*d,level:0}),near=at(26),far=at(86),yaw=Math.atan2(dir.y,dir.x)
   if(!outside(near)||!outside(far)||!visible(world,far,point)||!visible(world,near,point)||!traversable(scene,world,far,point,'walk'))continue
   if(!interest([far],scene.map.header.bounds,false).active.has(cellId(point))||!interest([near],scene.map.header.bounds,false).active.has(cellId(point)))continue
   if(inLivingView(livingViewCone(far,yaw,true),point)||!inLivingView(livingViewCone(near,yaw,false),point))continue
   // A real open straight player route, not a teleport or artificial wall.
   if(Array.from({length:44},(_,i)=>at(22+i*1.5)).some(q=>!outside(q)))continue
   route={point,near,far,dir,yaw};break
  }
  if(route)break
 }
 assert(route,'actual clear open native training path, pending point invisible at 86m but visible at 26m')
 for(const [i,id] of ids.entries()){
  const p=world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)
  Object.assign(p,i?route.near:route.far);p.motion.yaw=route.yaw;p.weaponYaw=route.yaw;p.aimYaw=route.yaw
 }
 const cell=cellId(route.point),group:PopulationGroup={id:cell,cell,kind:'sparse',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,pendingMembers:{'0':{...route.point,place:'resident'}}}
 world.population={version:1,groups:{[cell]:group},last:0}
 assert.equal(distance(world.players[ids[0]],route.point).toFixed(3),'86.000')
 return {world,scene,route,group}
}
