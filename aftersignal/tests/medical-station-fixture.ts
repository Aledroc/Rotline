import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {materialize} from '../interiors/supplies.ts'
import {initialize,readyActor} from '../inventory/state.ts'
import {grant,ground,rollDrops,updateCarry} from '../inventory/actors.ts'
import {children,move,rootOf} from '../inventory/ledger.ts'
import {wound} from '../survival/trauma.ts'
import {traversable} from '../worldgen/scene.ts'
/** Use an actual distinct tagged clinic, not the campaign doctor's cot.
 * The archived clinic is looted, so the shared reserve begins with an
 * explicit physical player donation (the browser does the transfer). */
export function medicalFixture(ids:string[]){
 const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene)
 const plan=scene.plans.get('osm/way/408835086@0/0/0')!,f=floorOf(scene,plan)!
 assert.notEqual(world.sites[4].plan,plan.id);assert.equal(plan.uses[0].source,'healthcare')
 const room=f.zones.find(z=>z.kind==='treatment')!,fixture=f.fixtures.find(v=>v.room===room.id&&v.kind==='trolley')!
 const [helper,patient]=ids
 world.mobs=[]
 world.players[helper]=spawnHero(world,'medic',0);world.players[patient]=spawnHero(world,'mechanic',1)
 initialize(world,"medical-station-shared-0");readyActor(world,helper);readyActor(world,patient)
 Object.assign(world.players[helper],fixture.stand)
 assert.ok(nearbyFixtures(world,world.players[helper]).includes(fixture))
 for(let i=0;i<16;i++){
  const q={x:fixture.stand.x+.65*Math.cos(i*Math.PI/8),y:fixture.stand.y+.65*Math.sin(i*Math.PI/8),level:f.level}
  if(zoneAt(f,q).id!==room.id||!traversable(scene,world,q,q,'walk')||!traversable(scene,world,q,fixture.stand,'hand')||
    !nearbyFixtures(world,q).includes(fixture))continue
  Object.assign(world.players[patient],q);break
 }
 assert.ok(nearbyFixtures(world,world.players[patient]).includes(fixture))
 const root=materialize(world,f,fixture)[0];assert.ok(root&&!root.opened)
 // district() already created the random ledger before initialize(secret).
 // This isolated donated-stock scenario starts with an empty unopened
 // trolley. Keep all naturally rolled items; move any to a separate actual
 // reserve, rather than deleting, rerolling or changing the world seed.
 if(root.contents.length){
  const s=world.store!,reserve=ground(s,world.sites[0],'Прежний запас клиники · тест')
  for(const thing of children(s,root))assert.equal(move(s,thing,reserve,thing.count,{internal:true}).code,'')
  rollDrops(world)
 }
 assert.equal(root.contents.length,0)
 const dressing=grant(world,patient,'med_01')!;assert.equal(rootOf(world.store!,dressing).owner,patient)
 wound(world,patient,3,4,'cut');updateCarry(world)
 return {scene,world,plan,f,room,fixture,root,dressing,helper,patient}
}
