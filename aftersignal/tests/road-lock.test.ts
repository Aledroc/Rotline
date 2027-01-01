import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnHero,interaction,type World} from '../sim.ts'
import {naturalFleet} from './road-density-fixture.ts'
import {restore} from '../persistence.ts'
import {readyActor} from '../inventory/state.ts'
import {personal,refresh,grant,ground} from '../inventory/actors.ts'
import {move,rootOf,verify} from '../inventory/ledger.ts'
import {search,view,reachables} from '../inventory/access.ts'
import {roadDoorPoint,boardRoad} from '../worldgen/road-control.ts'
import {roadCargoKey,roadCargoRear} from '../inventory/road-cargo.ts'
import {roadGloveKey,roadGlovePoint,roadKeyLabel,physicalRoadKey,projectedRoadKey,initializeRoadLocks,setRoadLock,validRoadLocks} from '../inventory/road-lock.ts'
import {roadWindowPoint,roadWindowRead,damageRoadWindow,toggleRoadWindow} from '../worldgen/road-windows.ts'
import {roadElectricalPoint,roadElectricalReach} from '../inventory/road-electrical-service.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {vehicleBayLocked,canReachVehicleBay} from '../inventory/van-cargo.ts'
import {roadPrototype,roadKinds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {roomOptions} from '../interiors/actions.ts'
import type {Request} from '../inventory/model.ts'
const actor=(w:World,id:string,at:{x:number,y:number,level?:number})=>{const p=w.players[id]=spawnHero(w,'mechanic',Object.keys(w.players).length);Object.assign(p,at);readyActor(w,id);return p}
const open=(w:World,id:string,k:string,old?:number)=>search(w,id,{type:'Search',from:{id:k,rev:old??w.store!.roots[k].rev}} as Request)
function collectKey(w:World,id:string,v:RoadVehicle){const s=w.store!,k=s.items[s.roadLocks![v.id]],root=roadGloveKey(v);Object.assign(w.players[id],roadDoorPoint(v,0));assert.equal(open(w,id,root),'');assert.equal(move(s,k,personal(s,id,'pocket')).code,'');refresh(w,id);return k}

test('all eleven native OSM vehicles have separate finite glove roots and exactly one immutable physical key; actual front cabin access only',()=>{
 const {world:w}=naturalFleet(),s=w.store!,fleet=w.roadVehicles!;w.mobs=[];assert.deepEqual(fleet.map(v=>v.kind),roadKinds)
 const p=actor(w,'p',roadDoorPoint(fleet[0],0)),ids=Object.values(s.roadLocks!),van=structuredClone(s.roots['van/glove']);assert.equal(ids.length,11);assert.equal(new Set(ids).size,11)
 for(const [i,v] of fleet.entries()){
  const key=roadGloveKey(v),b=s.roots[key],k=s.items[s.roadLocks![v.id]];assert.equal(k.keyOwner,v.id);assert.equal(k.parent,key);assert.equal(k.count,1);assert.equal(b.capacityMl,5000);assert.equal(b.contents.length,1);assert.equal(b.tableVersion,2);assert.ok(roadKeyLabel(v.id));assert.ok(!b.open&&!v.locked)
  Object.assign(p,roadCargoRear(v));assert.ok(!roadGlovePoint(w,'p',v));assert.ok(!canReachVehicleBay(w,'p',key));assert.ok(!view(w,'p').items.some(r=>r.id===k.id))
  Object.assign(p,roadDoorPoint(v,0));assert.ok(roadGlovePoint(w,'p',v));assert.ok(canReachVehicleBay(w,'p',key));assert.ok(!canReachVehicleBay(w,'p',roadGloveKey(fleet[(i+1)%fleet.length])));assert.equal(quickOptions(w,'p',view(w,'p'),false).options.find(r=>r.id==='cargo')?.label,'Бардачок')
  assert.ok(view(w,'p').contacts.some(r=>r.id===key&&r.vehicle));assert.ok(!view(w,'p').items.some(r=>r.id===k.id));assert.equal(open(w,'p',key),'');assert.ok(v.gloveOpen&&b.open&&view(w,'p').items.some(r=>r.id===k.id));assert.equal(move(s,k,personal(s,'p','pocket')).code,'');refresh(w,'p')
  assert.ok(projectedRoadKey(w,'p',v)&&physicalRoadKey(s,'p',k,v.id));assert.ok(!physicalRoadKey(s,'p',k,fleet[(i+1)%fleet.length].id));assert.equal(setRoadLock(w,'p',v,'lock',v.revision),'');assert.ok(v.locked&&!v.gloveOpen&&!b.open);assert.ok(!view(w,'p').roots.some(r=>r.id===key));assert.equal(setRoadLock(w,'p',v,'unlock',v.revision,k),'');assert.ok(!v.locked)
  assert.equal(open(w,'p',key),'');assert.equal(move(s,k,b).code,'');refresh(w,'p');assert.ok(!projectedRoadKey(w,'p',v))
 }
 assert.deepEqual(s.roots['van/glove'],van);assert.ok(verify(s));console.log('11 separate original road models, 11 unique physical keys and real 5L gloveboxes; correct front access, no rear/cross-car/hidden contents.')
})

test('wrong key and stale contexts denied, lock closes actual service/glove/cargo and protects cabin; damage alone does not grant access; open bed stays physical',()=>{
 const {world:w,scene}=naturalFleet(),s=w.store!,a=w.roadVehicles!.find(v=>v.kind==='sedan')!,b=w.roadVehicles!.find(v=>v.kind==='flatbed')!,ak=roadGloveKey(a),bk=roadGloveKey(b),cargo=roadCargoKey(a),bed=roadCargoKey(b);w.mobs=[]
 const p=actor(w,'p',roadDoorPoint(a,0)),q=actor(w,'q',roadDoorPoint(b,0)),ka=collectKey(w,'p',a),kb=collectKey(w,'q',b),van=structuredClone(s.van)
 Object.assign(p,roadElectricalPoint(a));assert.ok(setRoadServicePanel(w,'p',a,a.revision,true));Object.assign(q,roadCargoRear(a));assert.equal(open(w,'q',cargo),'');assert.ok(a.serviceOpen&&a.gloveOpen&&a.cargoOpen);const oldRev=s.roots[cargo].rev,rev=a.revision
 Object.assign(p,roadDoorPoint(a,0));assert.equal(setRoadLock(w,'p',a,'lock',rev),'');assert.ok(a.locked&&!a.serviceOpen&&!a.gloveOpen&&!a.cargoOpen);assert.ok(s.roots[cargo].rev>oldRev);assert.equal(open(w,'q',cargo,oldRev),'STALE_CONTAINER');assert.equal(open(w,'q',cargo),'NO_ACCESS');assert.ok(!reachables(w,'q').allowed.has(cargo));assert.ok(vehicleBayLocked(w,cargo)&&vehicleBayLocked(w,ak))
 Object.assign(q,roadDoorPoint(a,1));assert.ok(!boardRoad(w,'q',a,1,a.revision));assert.match(interaction(w,'q')?.label??'',/заперт/);assert.match(setRoadLock(w,'q',a,'unlock',a.revision,kb),/ключ/);assert.equal(setRoadLock(w,'p',a,'unlock',rev,ka),'STALE_CONTAINER');assert.equal(open(w,'q',ak),'NO_ACCESS');assert.ok(!toggleRoadWindow(w,a,'0-right'));assert.ok(!roomOptions(w,'q').some(x=>x.op==='road-unlock-breach'));assert.ok(quickOptions(w,'q',view(w,'q'),false).options.find(x=>x.id==='seat')?.reason)
 Object.assign(q,roadElectricalPoint(a));assert.ok(!roadElectricalReach(w,'q',a));assert.ok(!setRoadServicePanel(w,'q',a,a.revision,true));Object.assign(q,roadWindowPoint(a,'0-right',.52));assert.ok(damageRoadWindow(w,a,'0-right',100));assert.ok(a.locked);assert.equal(roadWindowRead(w,a,'0-right').condition,0);assert.equal(setRoadLock(w,'q',a,'breach',a.revision),'');assert.ok(!a.locked);assert.equal(roadWindowRead(w,a,'0-right').condition,0)
 assert.equal(setRoadLock(w,'p',a,'lock',a.revision,ka),'');assert.equal(move(s,ka,ground(s,p)).code,'');refresh(w,'p');assert.ok(!physicalRoadKey(s,'p',ka));assert.match(setRoadLock(w,'p',a,'unlock',a.revision),/ключ/);assert.equal(move(s,ka,personal(s,'q','pocket')).code,'');refresh(w,'q');Object.assign(q,roadDoorPoint(a,1));assert.equal(setRoadLock(w,'q',a,'unlock',a.revision,ka),'');assert.equal(rootOf(s,ka).owner,'q')
 // The flatbed has no lid. Locking its cab ends the old cargo session but
 // never invents a physical barrier to open cargo; actual new search works.
 Object.assign(q,roadCargoRear(b));assert.equal(open(w,'q',bed),'');const revBed=s.roots[bed].rev;Object.assign(q,roadDoorPoint(b,0));assert.equal(setRoadLock(w,'q',b,'lock',b.revision,kb),'');assert.ok(b.locked&&!b.cargoOpen&&!b.gloveOpen&&s.roots[bed].rev>revBed);assert.equal(open(w,'q',bk),'NO_ACCESS');Object.assign(q,roadCargoRear(b));assert.ok(!vehicleBayLocked(w,bed)&&canReachVehicleBay(w,'q',bed));assert.equal(open(w,'q',bed),'');assert.ok(b.locked&&b.cargoOpen);assert.match(quickOptions(w,'q',view(w,'q'),false).options.find(x=>x.id==='cargo')?.detail??'',/открытый кузов доступен/)
 const expected=structuredClone(s.roadLocks),clone=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(clone.store!.roadLocks,expected);assert.equal(clone.roadVehicles!.find(v=>v.id===b.id)!.locked,true);assert.equal(clone.roadVehicles!.find(v=>v.id===b.id)!.cargoOpen,true);assert.equal(rootOf(clone.store!,clone.store!.items[ka.id]).owner,'q');assert.deepEqual(clone.store!.van,van);assert.ok(verify(clone.store!))
})

test('legacy absent glove roots receive one empty-except-key root, all previous components and stock/poses preserved; no reroll after key lost and counterfeit identity rejected',()=>{
 const {world:w,scene}=naturalFleet(),s=w.store!;w.mobs=[];const a=w.roadVehicles![0],key=roadGloveKey(a),van=structuredClone(s.van)
 for(const v of w.roadVehicles!){delete s.items[s.roadLocks![v.id]];delete s.roots[roadGloveKey(v)]}delete s.roadLocks
 const prior=structuredClone(s),poses=structuredClone(w.roadVehicles),saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene),r=saved.store!;assert.deepEqual(saved.roadVehicles,poses);assert.deepEqual(r.van,van)
 // The normal restore updates some temporal stock metadata; identities and
 // physical contents of all old roots and old items remain exact.
 for(const [id,b] of Object.entries(prior.roots))assert.deepEqual(r.roots[id].contents,b.contents)
 for(const [id,item] of Object.entries(prior.items))assert.equal(r.items[id].parent,item.parent)
 assert.equal(Object.keys(r.roadLocks!).length,11);assert.equal(r.roots[key].contents.length,1);const once=JSON.stringify(r);initializeRoadLocks(saved);assert.equal(JSON.stringify(r),once)
 const id=r.roadLocks![a.id];r.roots[key].contents=[];delete r.items[id];assert.ok(validRoadLocks(r));initializeRoadLocks(saved);assert.equal(r.roadLocks![a.id],id);assert.equal(r.roots[key].contents.length,0);assert.ok(verify(r))
 const p=actor(saved,'p',roadDoorPoint(saved.roadVehicles![0],0)),fake=grant(saved,'p','pocket_02');fake.keyOwner=a.id;assert.ok(!physicalRoadKey(r,'p',fake,a.id));assert.ok(!validRoadLocks(r));delete fake.keyOwner;refresh(saved,'p');assert.ok(p.online&&verify(r))
})
