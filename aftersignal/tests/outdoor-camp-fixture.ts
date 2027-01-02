import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {planAt,type Position} from '../worldgen/scene.ts'
import {around,distance,grow} from '../worldgen/spatial.ts'
import {shapeBounds,orientedBox} from '../worldgen/shape.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,ground,rollDrops,refresh} from '../inventory/actors.ts'
import {issue,rootOf,verify} from '../inventory/ledger.ts'
import {deployTent,tentPlacement} from '../inventory/tent.ts'
import {tentL,tentB,underTent} from '../inventory/tent-shape.ts'
import {buildStorage,validStoragePlacement,type StoragePlacement} from '../inventory/storage.ts'
import {campAreaClear,prepareCamp} from '../inventory/camp-claim.ts'
import {campCorners,campKit,type CampPlan} from '../inventory/camp-claim-shape.ts'
import {roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {freeHands} from '../survival/model.ts'

/** Actual pinned Vaduz geometry. Existing physical tent/65L crate placement
 * APIs set up one prior save; new stakes craft/claim actions happen in game.
 * No generated replacement ground or post-entry teleport. */
export function outdoorCampFixture(ids:readonly string[]){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene),s=w.store!
 assert.equal(scene.map.header.kind,'osm');assert.ok(!scene.map.header.testFixture)
 w.mobs=[];w.t=(720-1100+1440)%1440*50;delete w.settlement.day
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 const [aid,bid]=ids,a=w.players[aid],b=w.players[bid],base=w.sites[0].outside!
 type Placement={deployAt:Position,crateStand:Position,tent:NonNullable<ReturnType<typeof tentPlacement>>,crate:StoragePlacement,at:Position,peer:Position}
 let placement:Placement|undefined
 const safe=(p:Position)=>clear(w,p)&&!planAt(scene,p)&&!nearVanHull(w,p,.55)&&!(w.roadVehicles??[]).some(v=>roadHullContains(v,p,.6))
 // Search for a genuine small off-road sheltered clearing using cheap
 // static bounds first. No stock/roots are generated until one fits.
 scan:for(let radius=9;radius<=65;radius+=2)for(let i=0;i<32;i++){
  const n=i*Math.PI/16,center={x:Math.round((base.x+radius*Math.cos(n))*4)/4,y:Math.round((base.y+radius*Math.sin(n))*4)/4,level:0}
  if(!campAreaClear(scene,around(center,2.7)))continue
  const deployAt={x:center.x-1.6,y:center.y,level:0};Object.assign(a,deployAt);a.motion.yaw=0;if(!safe(deployAt))continue
  const tent=tentPlacement(w,aid);if(!tent||distance(tent,center)>1.2)continue
  const crateWhere={x:Math.round((tent.x+1.85)*4)/4,y:tent.y,level:0},crateStand={x:crateWhere.x+.96,y:crateWhere.y,level:0},crate:StoragePlacement={kind:'crate',where:crateWhere,yaw:0}
  Object.assign(a,crateStand);if(!safe(crateStand)||!safe(crateWhere)||!validStoragePlacement(w,aid,crate))continue
  const t=shapeBounds(orientedBox(tent,{x:Math.cos(tent.tentYaw),y:Math.sin(tent.tentYaw)},tentL,tentB)),c=shapeBounds(orientedBox(crateWhere,{x:1,y:0},.34,.205)),bounds=grow({left:Math.min(t.left,c.left),right:Math.max(t.right,c.right),bottom:Math.min(t.bottom,c.bottom),top:Math.max(t.top,c.top)},.65)
  if(!campAreaClear(scene,bounds))continue
  for(const anchor of campCorners(bounds)){
   const at={x:anchor.x+(anchor.x<tent.x?-.20:.20),y:anchor.y+(anchor.y<tent.y?-.20:.20),level:0}
   if(!safe(at)||distance(at,tent)>4||distance(at,crateWhere)>4||!visible(w,at,tent,false)||!visible(w,at,crateWhere,false))continue
   for(const r of [1.12,1.22,1.32])for(let n=0;n<32;n++){
    const peer={x:tent.x+r*Math.cos(n*Math.PI/16),y:tent.y+r*Math.sin(n*Math.PI/16),level:0}
    if(distance(peer,anchor)>1.25||distance(peer,at)<.55||distance(peer,crateWhere)>4||underTent(tent,peer,.18)||!safe(peer)||!visible(w,peer,anchor,false)||!visible(w,peer,tent,false)||!visible(w,peer,crateWhere,false))continue
    placement={deployAt,crateStand,tent,crate,at,peer};break scan
   }
  }
 }
 assert.ok(placement,'actual mapped outdoor clearing with tent, stock and safe corner for two actors')
 const {at,peer,deployAt,crateStand}=placement
 Object.assign(a,deployAt);a.motion.yaw=0;const tent=grant(w,aid,'camp_01');assert.equal(rootOf(s,tent).owner,aid);assert.equal(deployTent(w,aid,tent),'')
 const tentRoot=rootOf(s,tent);assert.equal(tentRoot.where!.x,placement.tent.x);assert.equal(tentRoot.where!.y,placement.tent.y)
 Object.assign(a,crateStand);assert.ok(validStoragePlacement(w,aid,placement.crate));const crate=buildStorage(w,aid,placement.crate),crateRoot=rootOf(s,crate),stock=issue(s,crate,'drink_01')
 Object.assign(a,at);Object.assign(b,peer);a.motion.yaw=0
 const plank=issue(s,ground(s,a,'Доска для колышков'),'build_01'),hatchet=grant(w,aid,'melee_04'),hammer=grant(w,aid,'tools_01'),peerHammer=grant(w,bid,'tools_01'),peerKit=grant(w,bid,campKit)
 rollDrops(w);refresh(w,aid);refresh(w,bid)
 assert.equal(rootOf(s,hatchet).owner,aid);assert.equal(rootOf(s,hammer).owner,aid);assert.equal(rootOf(s,peerHammer).owner,bid);assert.equal(rootOf(s,peerKit).owner,bid);assert.equal(freeHands(a),2);assert.equal(freeHands(b),2)
 const plan=prepareCamp(w,aid).plan,peerPlan=prepareCamp(w,bid).plan;assert.ok(plan&&peerPlan,'actual same site and both reaches');assert.equal(plan.camp.tent,tent.id);assert.equal(plan.camp.crate,crate.id);assert.deepEqual(peerPlan.camp.bounds,plan.camp.bounds);assert.ok(distance(peer,plan.anchor)<=1.4);assert.ok(verify(s))
 console.log('ROTLINE_ACTUAL_CAMP_FIXTURE '+JSON.stringify({region:w.region,at,peer,tent:tent.id,crate:crate.id,stock:stock.id,bounds:plan.camp.bounds,anchor:plan.anchor,exit:plan.camp.exit}))
 return {w,scene,at,peer,deployAt,tent,crate,stock,tentRoot,crateRoot,plank,hatchet,hammer,peerHammer,peerKit,plan:plan as CampPlan}
}
