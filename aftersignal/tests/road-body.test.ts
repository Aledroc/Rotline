import test from 'node:test'
import assert from 'node:assert/strict'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
import {roadCrashFixture} from './road-body-fixture.ts'
import {roadElectricalServiceView} from '../inventory/road-electrical-service.ts'
import {roadBodyServiceView,serviceRoadBody} from '../inventory/road-body-service.ts'
import {roadRadiator} from '../worldgen/road-cooling.ts'
import {roadRadiatorImpact,impactRoadBody} from '../worldgen/road-body.ts'
import {roadOilFilter} from '../worldgen/road-oil.ts'
import {roadWheelPart} from '../worldgen/road-wheels.ts'
import {boardRoad,driveRoad,roadDoorPoint,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {normalizeYaw} from '../worldgen/van-dynamics.ts'
import {streamState} from '../worldgen/sync.ts'
import {grant,refresh,owned} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {roadWorkshopRows} from '../hud/road-workshop.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {restore} from '../persistence.ts'

test('Actual swept OSM forward solid contact retains body damage and stops, hits mounted nose radiator once; reverse/terrain/cab do not harm radiator',()=>{
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,rad=roadRadiator(s,a)!,other=roadRadiator(s,b)!,van=s.items[s.equipment.auto_05].durability,route=roadCrashFixture(w,scene,'p',a)
 assert.ok(boardRoad(w,'p',a,0,a.revision));let moving=false,max=0
 for(let n=0;n<150;n++){driveRoad(w,'p',a,route.key,undefined,20);max=Math.max(max,a.speed);if(moving&&a.speed===0)break;if(a.speed>3)moving=true}
 assert.ok(moving&&max>10);assert.equal(a.speed,0);assert.ok(a.condition<75);assert.equal(a.condition,Math.max(0,100-Math.round(route.hit*route.hit*roadPrototype(a.kind).impact)));assert.ok(rad.durability<100);assert.equal(other.durability,100);assert.equal(s.items[s.equipment.auto_05].durability,van);const damage=a.condition,radDamage=rad.durability,count=w.events.filter(x=>x.action==='vehicle-impact').length;assert.equal(count,1)
 for(let n=0;n<35;n++)driveRoad(w,'p',a,route.key,undefined,20);assert.equal(a.condition,damage);assert.equal(rad.durability,radDamage);assert.equal(w.events.filter(x=>x.action==='vehicle-impact').length,count)
 Object.assign(a,route.start,{speed:8});driveRoad(w,'p',a,route.key,streamState(),20);assert.equal(a.speed,0);assert.equal(a.condition,damage);assert.equal(rad.durability,radDamage)
 // Same actual geometry and actual swept reverse into facade. Fresh physical
 // test state, not runtime teleport; reverse has no front-radiator damage.
 Object.assign(a,route.start,{yaw:normalizeYaw(route.start.yaw+Math.PI),speed:0,condition:100});rad.durability=100;let backing=false
 for(let n=0;n<180;n++){driveRoad(w,'p',a,route.key,undefined,20);if(backing&&a.speed===0)break;if(a.speed< -3)backing=true}
 assert.ok(backing);assert.equal(a.speed,0);assert.ok(a.condition<100);assert.equal(rad.durability,100);assert.equal(roadRadiatorImpact(scene,a,{...route.stop,speed:-4}),false);assert.equal(roadRadiatorImpact(scene,b,{...route.stop,speed:8}),false);impactRoadBody(w,b,6,true);assert.equal(other.durability,100);assert.ok(b.condition<100);assert.ok(verify(s))
})
test('Actual parked road body service exact condition token, real finite resources, no radiator/engine/other car magic, restart',()=>{
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,rad=roadRadiator(s,a)!,filter=roadOilFilter(s,a)!,wheel=roadWheelPart(s,a,'fl')!,van=structuredClone(s.van)
 a.condition=59;b.condition=64;rad.durability=61;s.roadOil![a.id].engine=76;const beforeOther=structuredClone(b),beforeFilter=filter.durability,beforeWheel=wheel.durability
 const metal=grant(w,'p','salvage_11'),fastener=grant(w,'p','salvage_12'),hammer=owned(s,'p','tools_01').find(x=>x.durability>0)??grant(w,'p','tools_01'),key=owned(s,'p','tools_04').find(x=>x.durability>0)??grant(w,'p','tools_04');refresh(w,'p');assert.equal(roadBodyServiceView(w,'p',a),undefined)
 assert.ok(setRoadServicePanel(w,'p',a,a.revision,true));assert.ok(setRoadServicePanel(w,'q',b,b.revision,true));const av=roadBodyServiceView(w,'p',a)!,bv=roadBodyServiceView(w,'q',b)!;assert.notEqual(serviceRoadBody(w,'q',metal,av.option),'');assert.notEqual(serviceRoadBody(w,'p',metal,bv.option),'')
 s.roadCooling![a.id].temp=101;assert.match(serviceRoadBody(w,'p',metal,av.option),/горячий/);s.roadCooling![a.id].temp=20
 const actions=quickOptions(w,'p',view(w,'p'),false);assert.equal(actions.options.find(x=>x.id==='road-body')?.action?.kind,'item');const row=roadWorkshopRows(a,roadElectricalServiceView(w,'p')!).find(r=>r.key==='body')!;assert.equal(row.value,59);assert.deepEqual(row.actions,['road-body']);assert.equal(serviceRoadBody(w,'p',metal,av.option),'');assert.equal(a.condition,77);assert.equal(s.items[metal.id],undefined);assert.equal(s.items[fastener.id],undefined);assert.ok(hammer.durability<100&&key.durability<100);assert.equal(rad.durability,61);assert.equal(s.roadOil![a.id].engine,76);assert.equal(filter.durability,beforeFilter);assert.equal(wheel.durability,beforeWheel);assert.equal(b.condition,beforeOther.condition)
 const metal2=grant(w,'p','salvage_11'),fastener2=grant(w,'p','salvage_12');refresh(w,'p');assert.equal(serviceRoadBody(w,'p',metal2,av.option),'STALE_CONTAINER');assert.equal(s.items[metal2.id],metal2);assert.equal(serviceRoadBody(w,'p',metal2,roadBodyServiceView(w,'p',a)!.option),'');assert.equal(a.condition,95);assert.equal(s.items[fastener2.id],undefined);assert.deepEqual(s.van,van);assert.ok(verify(s));const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(saved.roadVehicles!.find(v=>v.id===a.id)!.condition,95);assert.equal(roadRadiator(saved.store!,a)!.durability,61);assert.ok(verify(saved.store!))
})
