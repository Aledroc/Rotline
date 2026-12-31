import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {materialize} from '../interiors/supplies.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {rootOf,touch} from '../inventory/ledger.ts'
import {traversable} from '../worldgen/scene.ts'
/** Actual archived OSM detached house, existing kitchen and refrigerator.
 * Starting provisions are test-save items, not granted by the feature. */
export function fridgeFixture(ids:string[]){
 const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene)
 const plan=scene.plans.get('osm/way/1056616220@0/0/0')!,f=floorOf(scene,plan)!
 const fridge=f.fixtures.find(v=>v.kind==='cold'&&!v.binding)!
 assert.notEqual(plan.id,world.sites[0].plan);assert.ok(fridge)
 const [owner,partner]=ids;world.mobs=[]
 world.players[owner]=spawnHero(world,'mechanic',0);world.players[partner]=spawnHero(world,'medic',1)
 readyActor(world,owner);readyActor(world,partner)
 Object.assign(world.players[owner],fridge.stand);assert.ok(nearbyFixtures(world,world.players[owner]).includes(fridge))
 for(let i=0;i<16;i++){
  const q={x:fridge.stand.x+.65*Math.cos(i*Math.PI/8),y:fridge.stand.y+.65*Math.sin(i*Math.PI/8),level:0}
  if(traversable(scene,world,q,q,'walk')&&nearbyFixtures(world,q).includes(fridge)){Object.assign(world.players[partner],q);break}
 }
 assert.ok(nearbyFixtures(world,world.players[partner]).includes(fridge))
 const root=materialize(world,f,fridge)[0]!,block=grant(world,owner,'power_05')!,food=grant(world,partner,'fresh_12')!,control=grant(world,partner,'fresh_12')!
 assert.ok(rootOf(world.store!,block).owner===owner&&rootOf(world.store!,food).owner===partner&&rootOf(world.store!,control).owner===partner)
 block.charge=10;touch(world.store!,block);updateCarry(world)
 return {scene,world,plan,f,fridge,root,block,food,control,owner,partner}
}
