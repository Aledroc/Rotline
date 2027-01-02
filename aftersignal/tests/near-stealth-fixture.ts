import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible,move,type Mob} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {buildScene} from '../worldgen/loader.ts'
import {populate} from '../infected/origin.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {traversable,planAt,type Position} from '../worldgen/scene.ts'
/** Existing actual training geometry, native camera0 movement basis. Pick
 * one genuinely clear .95m rear/front setup and an independent witness
 * behind the body. No new map, no runtime relocation/forced awareness. */
export function nearStealthFixture(ids:readonly [string,string]){
 const scene=buildScene('training'),world=district('training',scene),p=world.players[ids[0]]=spawnHero(world,'mechanic'),peer=world.players[ids[1]]=spawnHero(world,'mechanic',1)
 world.mobs=[];initialize(world)
 const anchors=[{x:930,y:910,level:0},...scene.map.spawn.map(q=>({...q,level:0})),...[-4,0,4].flatMap(x=>[-4,0,4].map(y=>({x:930+x,y:910+y,level:0})))]
 const directions=[{key:'d',x:1,y:1},{key:'s',x:1,y:-1},{key:'a',x:-1,y:-1},{key:'w',x:-1,y:1}]
 let chosen:{at:Position,rear:Position,front:Position,far:Position,witness:Position,u:{x:number,y:number},key:string}|undefined
 find:for(const at of anchors){
  if(!clear(world,at)||planAt(scene,at))continue
  for(const d of directions){
   const u={x:d.x/Math.SQRT2,y:d.y/Math.SQRT2},side=leftNormal(u),point=(n:number):Position=>({...offset(at,u,n),level:0}),rear=point(-.95),front=point(.95),far=point(-1.35)
   if(![rear,front,far].every(q=>clear(world,q)&&!planAt(scene,q)&&visible(world,at,q,false)&&traversable(scene,world,at,q,'walk')))continue
   const probe={...rear};for(let k=0;k<8;k++)move(world,probe,u,.9)
   if(distance(probe,rear)<.35||distance(probe,at)<.5)continue
   const witnesses=[2.5,3,3.8].flatMap(r=>[0,.8,-.8,1.3,-1.3].map(q=>({...offset(offset(at,u,-r),side,q),level:0})))
   let witness:Position|undefined
   for(const q of witnesses)if(clear(world,q)&&!planAt(scene,q)&&visible(world,q,at,false)&&distance(q,at)>1.5){witness=q;break}
   if(!witness)continue
   chosen={at,rear,front,far,witness,u,key:d.key};break find
  }
 }
 assert.ok(chosen,'actual native rear/front and quiet movement path')
 Object.assign(p,chosen.rear,{online:true});Object.assign(peer,chosen.witness,{online:true})
 p.motion.pace=0;p.motion.step=0
 const mob:Mob={...chosen.at,hp:100,cool:0,form:'ordinary',sight:{yaw:Math.atan2(chosen.u.y,chosen.u.x),progress:{}}}
 populate(world,mob,'resident');mob.form='ordinary';world.mobs=[mob]
 return {world,scene,p,peer,mob,ids,...chosen}
}
