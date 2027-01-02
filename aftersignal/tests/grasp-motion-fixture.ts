import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {beginGrasp} from '../infected/grapple.ts'
import {identifyMob} from '../characters/defence.ts'
import {traversable} from '../worldgen/scene.ts'
/** Existing native training scene and a real existing infected body/UID.
 * Prepared initial physical positions and genuine beginGrasp, never
 * force a lock/escape or mutate the live game after entry. */
export function graspMotionFixture(ids:readonly [string,string],close=false){
 const scene=buildScene('training'),world=district('training',scene),p=world.players[ids[0]]=spawnHero(world,'mechanic'),peer=world.players[ids[1]]=spawnHero(world,'medic',1)
 readyActor(world,ids[0]);readyActor(world,ids[1])
 Object.assign(p,{x:930,y:910,level:0,hp:100,energy:100,water:100,food:100,alertness:100,online:true})
 Object.assign(peer,{x:933,y:912,level:0,online:true})
 const z=world.mobs[0];assert(z)
 Object.assign(z,{x:930-(close?.75:1.10),y:910,level:0,hp:100,cool:0,form:'ordinary',track:undefined})
 delete z.grasp;delete z.grab
 world.mobs=[z];identifyMob(world,z)
 assert(clear(world,p)&&clear(world,z)&&clear(world,peer)&&visible(world,z,p,false))
 assert(traversable(scene,world,p,{x:p.x+.9,y:p.y+.9,level:0},'walk'))
 assert(beginGrasp(world,z,ids[0]));assert(z.uid)
 return {world,scene,p,peer,z,ids,control:{x:1,y:1,run:false,slow:false,quiet:false}}
}
