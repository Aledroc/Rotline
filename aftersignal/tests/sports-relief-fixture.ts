import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {fixtureStockContext,searchable,sections} from '../interiors/supplies.ts'
import {readyActor} from '../inventory/state.ts'
import {traversable,type Position} from '../worldgen/scene.ts'
import {draw,profileOf,type Pick,type Profile} from '../inventory/profiles.ts'
import {waterTypes} from '../inventory/catalog.ts'
import type {Fixture} from '../interiors/model.ts'
/** Actual existing OSM-labelled Schellenberg sports centre, no generator or
 * geometry overrides. Select a deterministic isolated test seed for actual
 * finite water and one ordinary sports/hygiene item, not runtime rerolls. */
export function sportsReliefFixture(ids:string[]){
 const scene=buildScene('osm-47.231,9.546~map'),world=district(scene.map.header.id,scene),plan=scene.plans.get('osm/way/978191121@0/0/0')!,f=floorOf(scene,plan)!,s=world.store!
 assert.ok(plan&&f);assert.equal(plan.uses[0].kind,'sports_centre');assert.equal(f.program.kind,'sports_centre');assert.equal(plan.uses[0].source,'leisure')
 let found:{v:Fixture,peer:Position}|undefined
 const candidates=f.fixtures.filter(v=>!v.key&&!v.binding&&!v.grants&&searchable(v)&&profileOf(f,v)==='sports_relief').sort((a,b)=>sections(a).length-sections(b).length||a.id.localeCompare(b.id))
 for(const v of candidates){if(!traversable(scene,world,v.stand,v.stand,'walk')||!nearbyFixtures(world,v.stand).includes(v))continue
  const peer=Array.from({length:16},(_,i)=>({x:v.stand.x+.65*Math.cos(i*Math.PI/8),y:v.stand.y+.65*Math.sin(i*Math.PI/8),level:f.level})).find(q=>zoneAt(f,q).id===v.room&&traversable(scene,world,q,q,'walk')&&nearbyFixtures(world,q).includes(v))
  if(peer){found={v,peer};break}
 }
 assert.ok(found,'actual sports centre reachable original role storage: '+JSON.stringify(candidates.map(v=>[v.id,v.kind,v.room])));const {v,peer}=found
 const [owner,partner]=ids;world.mobs=[];world.players[owner]=spawnHero(world,'mechanic',0);world.players[partner]=spawnHero(world,'medic',1);readyActor(world,owner);readyActor(world,partner)
 Object.assign(world.players[owner],v.stand,{water:80});Object.assign(world.players[partner],peer,{water:80})
 const ctx=fixtureStockContext(world,f,v);let seed='',expected:Pick[]=[]
 for(let i=0;i<512;i++){const candidate='actual-sports-relief-'+i,rows=draw(candidate,v.id,'sports_relief',ctx);if(rows.length===2&&rows[0]?.id==='drink_01'&&rows[1]&&!waterTypes.includes(rows[1].id)){seed=candidate;expected=rows as Pick[];break}}
 assert.ok(seed);s.seed=seed // isolated before first materialization; no runtime retry loop
 const former:Profile=v.kind==='locker'?'wardrobe':v.kind==='pack'?'luggage':v.kind==='pallet'?'warehouse':'domestic'
 assert.ok(!s.searched[v.id]);console.log('ROTLINE_ACTUAL_SPORTS_RELIEF_FIXTURE '+JSON.stringify({plan:plan.id,fixture:v.id,role:f.program.kind,room:f.zones.find(z=>z.id===v.room)?.kind,kind:v.kind,history:plan.history,seed,expected:expected.map(i=>[i.id,i.count]),former,sections:sections(v).length}))
 return {scene,world,plan,f,v,owner,partner,ctx,expected,former}
}
