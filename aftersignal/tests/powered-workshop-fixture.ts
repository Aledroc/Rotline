import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {planAt,traversable,type Plan,type Position} from '../worldgen/scene.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,ground,owned,updateCarry,rollDrops,refresh} from '../inventory/actors.ts'
import {issue,rootOf,touch,verify} from '../inventory/ledger.ts'
import {reachables} from '../inventory/access.ts'
import {workshopPowerView} from '../inventory/workshop-power.ts'
import {day} from '../characters/growth.ts'

/** Actual pinned garage, real authored workbench and native reachable
 * standing points, ordinary existing physical tools/parts/reserve/cart. */
export function poweredWorkshopFixture(ids:readonly [string,string]){
 const [owner,peer]=ids,scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene)
 assert.equal(scene.map.header.kind,'osm');assert.ok(!scene.map.header.testFixture)
 w.t=6*day+(720-1100+1440)%1440*50;w.mobs=[];delete w.settlement.day
 for(const [i,id] of ids.entries())w.players[id]=spawnHero(w,'mechanic',i)
 const a=w.players[owner],b=w.players[peer],s=w.store!
 const preferred=['399332644','408835086'].map(id=>scene.plans.get('osm/way/'+id+'@0/0/0')).filter((p):p is Plan=>!!p)
 const plans=[...preferred,...scene.map.plans.filter(p=>p.level===0&&['garage','car_repair','industrial','workshop'].includes(p.kind)&&!preferred.includes(p)).slice(0,20)]
 let site:{plan:Plan,bench:NonNullable<ReturnType<typeof floorOf>>['fixtures'][number],ownerAt:Position,peerAt:Position,blockAt:Position}|undefined
 scan:for(const plan of plans){
  const f=floorOf(scene,plan);if(!f||f.legacyFallback)continue
  for(const bench of f.fixtures.filter(v=>v.kind==='workbench')){
   const ownerAt=bench.stand;if(!clear(w,ownerAt)||planAt(scene,ownerAt)?.id!==plan.id)continue
   const candidates=Array.from({length:16},(_,i)=>({x:ownerAt.x+.72*Math.cos(i*Math.PI/8),y:ownerAt.y+.72*Math.sin(i*Math.PI/8),level:0}))
   for(const peerAt of candidates){
    if(!clear(w,peerAt)||planAt(scene,peerAt)?.id!==plan.id||zoneAt(f,peerAt).id!==bench.room||!visible(w,peerAt,ownerAt,false)||!traversable(scene,w,ownerAt,peerAt,'walk'))continue
    Object.assign(a,ownerAt);Object.assign(b,peerAt)
    if(![a,b].every(p=>nearbyFixtures(w,p).some(v=>v.id===bench.id)))continue
    // Actual peer can drop at their stand and both can still access power.
    if(!traversable(scene,w,bench.stand,peerAt,'hand')||!traversable(scene,w,peerAt,bench.stand,'hand'))continue
    site={plan,bench,ownerAt,peerAt,blockAt:ownerAt};break scan
   }
  }
 }
 assert.ok(site,'actual accessible garage workbench with two reachable same-room stands')
 Object.assign(a,site.ownerAt);Object.assign(b,site.peerAt);for(const id of ids)readyActor(w,id)
 const cartRoot=ground(s,site.ownerAt,'Грузовая тележка'),cart=issue(s,cartRoot,'carry_12'),cargo=issue(s,cart,'pantry_07',2)
 cart.durability=30;touch(s,cart)
 const peerCart=issue(s,ground(s,site.peerAt,'Вторая тележка'),'carry_12');peerCart.durability=35;touch(s,peerCart)
 const sourceRoot=ground(s,site.blockAt,'Резервный блок для верстака'),block=issue(s,sourceRoot,'power_05');block.charge=60;touch(s,block)
 const tool=owned(s,owner,'tools_04')[0]??grant(w,owner,'tools_04'),fasteners=grant(w,owner,'salvage_12',2),wheel=grant(w,owner,'cartpart_01')
 wheel.durability=82;touch(s,wheel)
 const peerTool=owned(s,peer,'tools_04')[0]??grant(w,peer,'tools_04'),peerWheel=grant(w,peer,'cartpart_01'),peerFasteners=grant(w,peer,'salvage_12',2)
 peerWheel.durability=85;touch(s,peerWheel)
 for(const [v,id] of [[tool,owner],[wheel,owner],[fasteners,owner],[peerTool,peer],[peerWheel,peer],[peerFasteners,peer]] as const)assert.equal(rootOf(s,v).owner,id)
 updateCarry(w);rollDrops(w);for(const id of ids){refresh(w,id);assert.equal(w.players[id].carry.hands,0);const ctx=reachables(w,id),power=workshopPowerView(w,id,ctx.roots,ctx.allowed);assert.equal(power?.source?.id,block.id,power?.reason);assert.ok(!power?.reason)}
 assert.ok(verify(s))
 console.log('ROTLINE_ACTUAL_WORKSHOP_FIXTURE '+JSON.stringify({plan:site.plan.id,bench:site.bench.id,ownerAt:site.ownerAt,peerAt:site.peerAt,source: block.id,cart:cart.id,cargo:cargo.id,wheel:wheel.id,fasteners:fasteners.id,initialCharge:block.charge}))
 return {w,s,scene,...site,a,b,owner,peer,cart,cargo,peerCart,sourceRoot,block,tool,wheel,fasteners}
}
