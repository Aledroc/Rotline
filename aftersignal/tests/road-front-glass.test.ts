import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadFrontGlassFixture,frontGlassApproach} from './road-front-glass-fixture.ts'
import {roadFrontGlassPart,roadFrontGlassRead,roadFrontGlassPublic,roadFrontGlassDef,roadFrontGlassSize,roadFrontGlassKey,initializeRoadFrontGlass,validRoadFrontGlass,damageRoadFrontGlass,frontGlassDefs} from '../worldgen/road-front-glass.ts'
import {reachableRoadFrontGlass,roadFrontGlassServiceView,removeRoadFrontGlass,serviceRoadFrontGlass} from '../inventory/road-front-glass-service.ts'
import {roadDoorPoint,boardRoad,leaveRoad} from '../worldgen/road-control.ts'
import {grant,owned,personal,refresh,ground} from '../inventory/actors.ts'
import {verify,rootOf,move,used,mass} from '../inventory/ledger.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {restore} from '../persistence.ts'
import {commonFrame} from '../inventory/public.ts'
import {startSwing,advanceSwing} from '../combat/melee.ts'
import {metabolism} from '../survival/conditions.ts'
import {cabinWindowLeak} from '../worldgen/van-windows.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize,searchable} from '../interiors/supplies.ts'
import {profileOf} from '../inventory/profiles.ts'
import {definition} from '../inventory/catalog.ts'
function toolset(w:ReturnType<typeof roadFrontGlassFixture>['world'],id:string){const s=w.store!;for(const k of ['tools_02','tools_04'])if(!owned(s,id,k).length)grant(w,id,k);refresh(w,id)}
function room(w:ReturnType<typeof roadFrontGlassFixture>['world'],id:string,op:string){const o=roomOptions(w,id).find(x=>x.op===op)!;assert.ok(o&&!o.reason,o?.reason);assert.ok(useRoom(w,id,exactIntentOf(o)));w.t=w.players[id].job!.until;workRoom(w,id,false);assert.ok(!w.players[id].job);return o}

test('all eleven actual compatible installed front windshields, legacy intact additive and exact sparse/isolated mounted IDs',()=>{
 const {world:w,scene}=roadFrontGlassFixture(['p','q']),s=w.store!,fleet=w.roadVehicles!,ids=new Set<string>();assert.equal(fleet.length,11)
 for(const v of fleet){const p=roadFrontGlassPart(s,v)!;assert.ok(p&&p.definitionId===roadFrontGlassDef(v.kind)&&p.parent===roadFrontGlassKey(v.id)&&!ids.has(p.id));ids.add(p.id);assert.equal(definition(p.definitionId).hands,2);assert.deepEqual(roadFrontGlassRead(w,v),{condition:100,generation:0});assert.equal(roadFrontGlassPublic(w,v),undefined)}assert.equal(ids.size,11);assert.ok(validRoadFrontGlass(s))
 const old=JSON.parse(JSON.stringify(w));for(const id of ids)delete old.store.items[id];for(const v of fleet)delete old.store.roots[roadFrontGlassKey(v.id)];delete old.store.roadFrontGlass;const poses=structuredClone(old.roadVehicles),side=structuredClone(old.store.roadWindows),van=structuredClone(old.store.van),keys=structuredClone(old.store.roadLocks),prior=Object.keys(old.store.items)
 const saved=restore(old,w.region,scene),r=saved.store!;assert.deepEqual(saved.roadVehicles,poses);assert.deepEqual(r.roadWindows,side);assert.deepEqual(r.van,van);assert.deepEqual(r.roadLocks,keys);for(const id of prior)assert.ok(r.items[id]);assert.equal(Object.keys(r.items).length,prior.length+11);const before=JSON.stringify(r);initializeRoadFrontGlass(saved);assert.equal(JSON.stringify(r),before);assert.ok(verify(r));const pub=JSON.parse(commonFrame(saved)+'}');assert.ok(pub.roadVehicles.every((v:{frontGlass?:unknown})=>!v.frontGlass));for(const p of Object.values(r.roadFrontGlass!))assert.ok(!JSON.stringify(pub).includes('"'+p.part+'"'));console.log('11 genuine mounted windshield components S/M/L; exact previous side/keys/poses and no loose stock, healthy frames unchanged.')
})

test('physical fixed windshield actual melee crack, staged break, compatible intact donor removal and same ID replacement; wrong size/stale reject, missing survives restart',()=>{
 const {world:w,scene,a,b,first,second}=roadFrontGlassFixture(['p','q']),s=w.store!,p=w.players.p,q=w.players.q,oldA=roadFrontGlassPart(s,a)!,oldB=roadFrontGlassPart(s,b)!,van=structuredClone(s.van),side=structuredClone(s.roadWindows);toolset(w,'p');toolset(w,'q')
 assert.equal(reachableRoadFrontGlass(w,'p')!.vehicle,a);assert.equal(reachableRoadFrontGlass(w,'q')!.vehicle,b);assert.ok(!quickOptions(w,'p',view(w,'p'),false).options.some(r=>r.id==='road-front-toggle'));assert.ok(quickOptions(w,'p',view(w,'p'),false).options.some(r=>r.id==='road-front-smash'))
 const bat=grant(w,'p','melee_01');if(bat.parent!==personal(s,'p','hands').id)assert.equal(move(s,bat,personal(s,'p','hands')).code,'');refresh(w,'p');const target=reachableRoadFrontGlass(w,'p')!.point;assert.ok(startSwing(w,'p',bat,{x:target.x-p.x,y:target.y-p.y}));w.t+=p.swing!.windup;advanceSwing(w,'p');assert.ok(oldA.durability>0&&oldA.durability<65);delete p.swing;p.cool=0;assert.equal(move(s,bat,ground(s,p)).code,'');refresh(w,'p');const stale=roadFrontGlassServiceView(w,'p')!.option;room(w,'p','road-front-smash');assert.equal(oldA.durability,0);assert.equal(oldB.durability,100)
 // Same compatible intact physical donor from another real compact car.
 const donorCar=w.roadVehicles!.find(v=>v.kind==='hatchback')!,donor=roadFrontGlassPart(s,donorCar)!;const approach=frontGlassApproach(w,'p',donorCar);assert.ok(approach);const before=roadFrontGlassRead(w,donorCar);assert.equal(removeRoadFrontGlass(w,'p',donorCar,donorCar.revision,before.generation),'');assert.equal(rootOf(s,donor).kind,'ground');assert.equal(roadFrontGlassRead(w,donorCar).missing,true);assert.equal(roadFrontGlassPart(s,donorCar),undefined);assert.equal(move(s,donor,personal(s,'p','hands')).code,'');refresh(w,'p');Object.assign(p,first);assert.equal(serviceRoadFrontGlass(w,'p',donor,stale),'STALE_CONTAINER');assert.notEqual(serviceRoadFrontGlass(w,'p',donor,roadFrontGlassServiceView(w,'q')!.option),'');assert.equal(serviceRoadFrontGlass(w,'p',donor,roadFrontGlassServiceView(w,'p')!.option),'');assert.equal(roadFrontGlassPart(s,a)!.id,donor.id);assert.equal(rootOf(s,oldA).kind,'ground')
 // Actual large windshield's same physical ID removed and replaced, while
 // a compact donor cannot be substituted in a truck/minibus frame.
 assert.equal(removeRoadFrontGlass(w,'q',b,b.revision,roadFrontGlassRead(w,b).generation),'');assert.equal(roadFrontGlassRead(w,b).missing,true);const wrong=grant(w,'q','auto_21');assert.equal(rootOf(s,wrong).owner,'q');assert.notEqual(serviceRoadFrontGlass(w,'q',wrong,roadFrontGlassServiceView(w,'q')!.option),'');assert.equal(move(s,wrong,ground(s,q)).code,'');refresh(w,'q');assert.equal(move(s,oldB,personal(s,'q','hands')).code,'');refresh(w,'q');assert.equal(serviceRoadFrontGlass(w,'q',oldB,roadFrontGlassServiceView(w,'q')!.option),'');assert.equal(roadFrontGlassPart(s,b)!.id,oldB.id);assert.deepEqual(s.roadWindows,side);assert.deepEqual(s.van,van)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(saved.store!.roadFrontGlass,s.roadFrontGlass);assert.equal(roadFrontGlassRead(saved,saved.roadVehicles!.find(v=>v.id===donorCar.id)!).missing,true);assert.equal(roadFrontGlassPart(saved.store!,saved.roadVehicles!.find(v=>v.id===a.id)!)!.id,donor.id);assert.ok(verify(saved.store!))
})

test('actual broken front aperture wets front seats more than farther rows, repaired cabin shelters; real garage supplies finite with correct dimensions and no reopening reroll',()=>{
 const {world:w,scene,a,b,first,second}=roadFrontGlassFixture(['p','q']),s=w.store!,p=w.players.p,q=w.players.q;toolset(w,'p');toolset(w,'q');assert.ok(damageRoadFrontGlass(w,b,100));Object.assign(q,roadDoorPoint(b,0));Object.assign(p,roadDoorPoint(b,2));assert.ok(boardRoad(w,'q',b,0,b.revision));assert.ok(boardRoad(w,'p',b,2,b.revision));assert.equal(cabinWindowLeak(w,'q'),.58);assert.equal(cabinWindowLeak(w,'p'),.22);p.vital.wet=q.vital.wet=0;p.vital.cold=q.vital.cold=0
 for(let n=0;n<150;n++){w.t+=20;metabolism(w,'q',false,false);metabolism(w,'p',false,false)}assert.ok(q.vital.wet>p.vital.wet&&q.vital.wet>0);assert.ok(q.vital.cold>p.vital.cold);assert.ok(leaveRoad(w,'p'));assert.ok(leaveRoad(w,'q'));Object.assign(q,second);const donor=grant(w,'q',roadFrontGlassDef(b.kind));assert.equal(rootOf(s,donor).owner,'q');assert.equal(serviceRoadFrontGlass(w,'q',donor,roadFrontGlassServiceView(w,'q')!.option),'');Object.assign(q,roadDoorPoint(b,0));assert.ok(boardRoad(w,'q',b,0,b.revision));assert.equal(cabinWindowLeak(w,'q'),0);const wet=q.vital.wet;for(let n=0;n<50;n++){w.t+=20;metabolism(w,'q',false,false)}assert.ok(q.vital.wet<wet)
 // Actual OSM role-specific garage/parts fixtures, not a generic shop or
 // free inventory grant. At most one new spare per previously unsearched bin.
 let found=0,checked=0;for(const plan of scene.plans.values()){const floor=floorOf(scene,plan);if(!floor)continue;for(const f of floor.fixtures){if(!searchable(f)||s.searched[f.id]||!['garage_shelf','garage_bulk'].includes(profileOf(floor,f)))continue;const bins=materialize(w,floor,f),rows=bins.flatMap(r=>r.contents.map(id=>s.items[id])).filter(v=>frontGlassDefs.some(k=>k===v.definitionId));checked++;assert.ok(rows.length<=1);found+=rows.length;for(const r of bins){assert.ok(used(s,r)<=r.capacityMl&&mass(s,r)<=r.maxLoadG)}const exact=bins.map(r=>r.contents.slice());assert.deepEqual(materialize(w,floor,f).map(r=>r.contents),exact)}}assert.ok(checked>0&&found>0,'actual deterministic finite garage windshield donor stock');assert.ok(verify(s));console.log('actual garage windshield stock '+found+'/'+checked+' real fixtures, dimensions and no re-search reroll; actual front/rear-row weather difference.')
})
