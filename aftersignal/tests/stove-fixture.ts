import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,ground,updateCarry} from '../inventory/actors.ts'
import {issue,rootOf,touch} from '../inventory/ledger.ts'
import {traversable} from '../worldgen/scene.ts'
import {kitchenStove} from '../inventory/stove.ts'
/** Real prepared Vaduz house, existing kitchen/geometry. Stock is explicitly
 * an isolated test-save fixture, not a production resource grant. */
export function stoveFixture(ids:string[]){
 const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene)
 const plan=scene.plans.get('osm/way/1057614980@0/0/0')!,floor=floorOf(scene,plan)!
 const stove=floor.fixtures.find(v=>kitchenStove(floor,v))!,[owner,partner]=ids
 assert.ok(stove);world.mobs=[]
 world.players[owner]=spawnHero(world,'mechanic',0);world.players[partner]=spawnHero(world,'medic',1)
 readyActor(world,owner);readyActor(world,partner)
 Object.assign(world.players[owner],stove.stand)
 for(let i=0;i<16;i++){
  const q={x:stove.stand.x+.64*Math.cos(i*Math.PI/8),y:stove.stand.y+.64*Math.sin(i*Math.PI/8),level:0}
  if(traversable(scene,world,q,q,'walk')&&nearbyFixtures(world,q).includes(stove)&&zoneAt(floor,q).id===stove.room){Object.assign(world.players[partner],q);break}
 }
 assert.ok(nearbyFixtures(world,world.players[owner]).includes(stove))
 assert.ok(nearbyFixtures(world,world.players[partner]).includes(stove))
 const s=world.store!,board=issue(s,ground(s,stove.stand),'build_01',1,world.t)
 const match=grant(world,owner,'camp_11'),lighter=grant(world,partner,'camp_12')
 const kettle=grant(world,partner,'kitchen_11'),vessel=grant(world,partner,'drink_01')
 assert.ok(rootOf(s,kettle).owner===partner&&rootOf(s,vessel).owner===partner)
 vessel.fluid={type:'drink_01',ml:500,quality:50,tempC:18,warm:0};touch(s,vessel)
 const potato=grant(world,partner,'fresh_01'),pan=grant(world,partner,'kitchen_01')
 assert.ok(rootOf(s,potato).owner===partner&&rootOf(s,pan).owner===partner)
 world.players[owner].vital.cold=40;world.players[partner].vital.cold=40
 updateCarry(world)
 return {scene,world,plan,floor,stove,owner,partner,board,match,lighter,kettle,vessel,potato,pan}
}
