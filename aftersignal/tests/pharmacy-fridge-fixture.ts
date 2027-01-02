import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {nearbyFixtures,canUnlock} from '../interiors/actions.ts'
import {fixtureStockContext,materialize} from '../interiors/supplies.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,stow,limit,refresh,updateCarry} from '../inventory/actors.ts'
import {children,rootOf,touch,verify} from '../inventory/ledger.ts'
import {draw,profileOf,type Pick} from '../inventory/profiles.ts'
import {traversable,type Plan,type Position} from '../worldgen/scene.ts'
import type {Fixture,Interior} from '../interiors/model.ts'
/** Actual existing archived Schellenberg small hospital fixture; no geometry alteration,
 * no new stock tables. A deterministic isolated test seed chooses a real
 * already-defined first shelf lot. The existing physical key is retrieved
 * from its generated source before the test starts. */
export function pharmacyFridgeFixture(ids:string[]){
 const scene=buildScene('osm-47.231,9.546~map'),world=district(scene.map.header.id,scene),s=world.store!
 // Residual cold naturally elapsed before the players arrived. The existing
 // unopened shelf will be materialized once, on actual access.
 world.t=7000;world.mobs=[]
 const preferred=scene.plans.get('osm/way/979391060@0/0/0')
 const clinics=new Set(['clinic','hospital','pharmacy','doctors']),candidates=[...(preferred?[preferred]:[]),...scene.plans.values()].filter((p,i,all)=>p.level===0&&p.usable&&p.id!==world.sites[0].plan&&(p===preferred||clinics.has(p.uses[0]?.kind??p.kind)||clinics.has(p.kind))&&all.indexOf(p)===i).slice(0,32)
 const diagnostics:unknown[]=[]
 let found:{plan:Plan,f:Interior,fridge:Fixture,donor:Fixture,peer:Position}|undefined
 for(const plan of candidates){const f=floorOf(scene,plan);if(!f)continue
  diagnostics.push({id:plan.id,area:plan.area,small:f.program.small,pharmacy:f.fixtures.filter(v=>v.kind==='pharmacy').map(v=>({id:v.id,key:!!v.key,binding:v.binding,actualDonor:f.fixtures.some(d=>d.grants===v.key&&!!v.key)}))})
  for(const fridge of f.fixtures.filter(v=>v.kind==='pharmacy'&&!v.binding&&v.key&&profileOf(f,v)==='cold_store')){
   const donor=f.fixtures.find(v=>v.grants===fridge.key&&!v.binding&&!v.key)
   if(!donor||!traversable(scene,world,donor.stand,donor.stand,'walk')||!nearbyFixtures(world,donor.stand).includes(donor)||!traversable(scene,world,fridge.stand,fridge.stand,'walk')||!nearbyFixtures(world,fridge.stand).includes(fridge))continue
   const peer=Array.from({length:16},(_,i)=>({x:fridge.stand.x+.65*Math.cos(i*Math.PI/8),y:fridge.stand.y+.65*Math.sin(i*Math.PI/8),level:f.level})).find(q=>zoneAt(f,q).id===fridge.room&&traversable(scene,world,q,q,'walk')&&nearbyFixtures(world,q).includes(fridge))
   if(peer){found={plan,f,fridge,donor,peer};break}
  }if(found)break
 }
 assert.ok(found,'actual existing reachable keyed pharmacy refrigerator and generated key source '+JSON.stringify(diagnostics));const {plan,f,fridge,donor,peer}=found
 const [owner,partner]=ids;world.players[owner]=spawnHero(world,'mechanic',0);world.players[partner]=spawnHero(world,'medic',1);readyActor(world,owner);readyActor(world,partner)
 Object.assign(world.players[owner],donor.stand);Object.assign(world.players[partner],peer)
 const ctx=fixtureStockContext(world,f,fridge);let seed='',expected:Pick[]=[]
 for(let i=0;i<128;i++){const candidate='pharmacy-refrigerator-'+i,rows=draw(candidate,fridge.id,'cold_store',ctx);if(rows[0]?.id==='clinic_12'){seed=candidate;expected=rows.filter((x):x is Pick=>!!x);break}}
 assert.ok(seed);s.seed=seed // isolated deterministic test seed, not a game reroll
 const key=children(s,materialize(world,f,donor)[0]!).find(v=>v.definitionId==='pocket_03'&&v.keyOwner===fridge.key)!
 assert.ok(key);assert.equal(stow(s,owner,key,1,limit(world.players[owner]),false,world.players[owner]).code,'');refresh(world,owner)
 assert.ok(canUnlock(world.players[owner],fridge.key));assert.ok(!canUnlock(world.players[partner],fridge.key));assert.ok(!s.searched[fridge.id]&&!world.geo!.changes[fridge.id]?.unlocked)
 Object.assign(world.players[owner],fridge.stand)
 const block=grant(world,owner,'power_05'),control=grant(world,partner,'clinic_12')
 assert.ok(rootOf(s,block).owner===owner&&rootOf(s,control).owner===partner&&!control.bound)
 block.charge=10;touch(s,block);updateCarry(world);assert.ok(verify(s))
 console.log('ROTLINE_ACTUAL_PHARMACY_FIXTURE '+JSON.stringify({plan:plan.id,fridge:fridge.id,existingKey:key.id,seed,actualRole:'cold_store',expected:expected.map(v=>[v.id,v.count])}))
 return {scene,world,plan,f,fridge,donor,key,block,control,owner,partner,expected}
}
