import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {materialize} from '../interiors/supplies.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {rootOf,touch} from '../inventory/ledger.ts'
import {traversable,type Plan,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import type {Interior,Fixture} from '../interiors/model.ts'
/** Actual archived OSM detached house, existing kitchen and refrigerator.
 * Starting provisions are test-save items, not granted by the feature. */
export function fridgeFixture(ids:string[]){
 const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene)
 // The original fixed house may legitimately rearrange under a newer
 // interior generator. Select an actual reachable physical fridge from
 // bounded nearby real residential ground plans; never alter its layout.
 const prior=scene.plans.get('osm/way/1056616220@0/0/0'),near=prior?.anchor??world.sites[0],residential=new Set(['house','detached','apartments','terrace'])
 const candidates=[...scene.plans.values()].filter(p=>p.level===0&&p.usable&&p.id!==world.sites[0].plan&&residential.has(p.uses[0]?.kind??p.kind)).sort((a,b)=>distance(a.anchor,near)-distance(b.anchor,near)||a.id.localeCompare(b.id)).slice(0,48)
 let found:{plan:Plan,f:Interior,fridge:Fixture,peer:Position}|undefined
 for(const plan of candidates){
  const f=floorOf(scene,plan);if(!f)continue
  for(const fridge of f.fixtures.filter(v=>v.kind==='cold'&&!v.binding&&f.zones.some(z=>z.id===v.room&&z.kind==='kitchen'))){
   if(!traversable(scene,world,fridge.stand,fridge.stand,'walk')||!nearbyFixtures(world,fridge.stand).includes(fridge))continue
   const peer=Array.from({length:16},(_,i)=>({x:fridge.stand.x+.65*Math.cos(i*Math.PI/8),y:fridge.stand.y+.65*Math.sin(i*Math.PI/8),level:0})).find(q=>traversable(scene,world,q,q,'walk')&&nearbyFixtures(world,q).includes(fridge))
   if(peer){found={plan,f,fridge,peer};break}
  }
  if(found)break
 }
 assert.ok(found,'actual nearby residential kitchen with a reachable real refrigerator');const {plan,f,fridge,peer}=found
 assert.notEqual(plan.id,world.sites[0].plan);console.log('ROTLINE_ACTUAL_FRIDGE_FIXTURE '+JSON.stringify({plan:plan.id,fridge:fridge.id}))
 const [owner,partner]=ids;world.mobs=[]
 world.players[owner]=spawnHero(world,'mechanic',0);world.players[partner]=spawnHero(world,'medic',1)
 readyActor(world,owner);readyActor(world,partner)
 Object.assign(world.players[owner],fridge.stand);assert.ok(nearbyFixtures(world,world.players[owner]).includes(fridge))
 Object.assign(world.players[partner],peer);assert.ok(nearbyFixtures(world,world.players[partner]).includes(fridge))
 const root=materialize(world,f,fridge)[0]!,block=grant(world,owner,'power_05')!,food=grant(world,partner,'fresh_12')!,control=grant(world,partner,'fresh_12')!
 assert.ok(rootOf(world.store!,block).owner===owner&&rootOf(world.store!,food).owner===partner&&rootOf(world.store!,control).owner===partner)
 block.charge=10;touch(world.store!,block);updateCarry(world)
 return {scene,world,plan,f,fridge,root,block,food,control,owner,partner}
}
