import test from 'node:test'
import assert from 'node:assert/strict'
import {restore} from '../persistence.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf,fluid,touch} from '../inventory/ledger.ts'
import {commonFrame} from '../inventory/public.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {roadCoolingKey,roadRadiator,roadFan,initializeRoadFans,roadCoolantCapacity,roadCoolingFactor,roadCoolingRead,advanceRoadCooling,initializeRoadCooling,validRoadCooling,roadRadiatorLeakRate} from '../worldgen/road-cooling.ts'
import {advanceRoadElectrical,roadElectricalPart} from '../worldgen/road-electrical.ts'
import {roadElectricalServiceView} from '../inventory/road-electrical-service.ts'
import {serviceRoadCooling,roadCoolingServiceView} from '../inventory/road-cooling-service.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {roadDoorPoint,boardRoad,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadRunning} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
test('Actual current fleet 11 physical radiators, finite per-body coolant, healthy additive legacy no reroll/other mounts/van changes',()=>{
 const {world:w,scene}=roadElectricalFixture(['p','q']),s=w.store!,fleet=w.roadVehicles!;assert.equal(fleet.length,11);assert.ok(validRoadCooling(s))
 const ids=new Set<string>(),caps=new Set<number>();for(const v of fleet){const p=roadRadiator(s,v)!;assert.ok(p&&p.definitionId==='auto_05'&&p.parent===roadCoolingKey(v.id)&&!ids.has(p.id));ids.add(p.id);const fan=roadFan(s,v)!;assert.ok(fan&&fan.parent===roadCoolingKey(v.id)&&!ids.has(fan.id));ids.add(fan.id);const r=s.roadCooling![v.id];assert.equal(r.coolant,roadCoolantCapacity(v.kind));caps.add(r.coolant);assert.equal(r.temp,20);assert.equal(roadCoolingFactor(w,v),1);assert.equal(roadCoolingRead(w,v),undefined)}assert.equal(ids.size,22);assert.ok(caps.size>=6)
 const legacy=JSON.parse(JSON.stringify(w)) as typeof w,st=legacy.store!;for(const id of ids)delete st.items[id];for(const v of fleet)delete st.roots[roadCoolingKey(v.id)];delete st.roadCooling
 const oldVan=structuredClone(st.van),oldEq=structuredClone(st.equipment),oldElectrical=structuredClone(st.roadElectrical),oldWheels=structuredClone(st.roadWheels),oldBrakes=structuredClone(st.roadBrakes),oldCars=structuredClone(legacy.roadVehicles),oldCargo=Object.fromEntries(Object.entries(st.roots).filter(([id])=>id.endsWith('/cargo')))
 const saved=restore(legacy,w.region,scene),r=saved.store!;assert.deepEqual(saved.roadVehicles,oldCars);assert.deepEqual(r.van,oldVan);assert.deepEqual(r.equipment,oldEq);assert.deepEqual(r.roadElectrical,oldElectrical);assert.deepEqual(r.roadWheels,oldWheels);assert.deepEqual(r.roadBrakes,oldBrakes);for(const [id,b] of Object.entries(oldCargo))assert.deepEqual(r.roots[id],b)
 const mount=structuredClone(r.roadCooling),n=Object.keys(r.items).length;initializeRoadCooling(saved);initializeRoadFans(saved);assert.deepEqual(r.roadCooling,mount);assert.equal(Object.keys(r.items).length,n);assert.ok(verify(r))
 const pub=JSON.parse(commonFrame(saved)+'}');assert.ok(!pub.roadCooling&&pub.roadVehicles.every((v:{cooling?:unknown})=>!v.cooling));for(const p of Object.values(mount!))assert.ok(!JSON.stringify(pub).includes('"'+p.part+'"'))
})
test('Actual separate running thermal systems, leak/derate/stall/cooldown and no electrical charging while latched; parked no new leakage',()=>{
 const {world:w,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,q=w.players.q,r=s.roadCooling![a.id],other=s.roadCooling![b.id],rad=roadRadiator(s,a)!
 rad.durability=5;r.coolant=50;r.temp=112;assert.equal(roadRadiatorLeakRate(s,a),36);assert.ok(Math.abs(roadCoolingFactor(w,a)-.55*.65)<1e-8);assert.ok(roadCoolingRead(w,a)?.radiatorFault&&roadCoolingRead(w,a)?.coolantLeak)
 Object.assign(p,roadDoorPoint(a,0));Object.assign(q,roadDoorPoint(b,0));assert.ok(boardRoad(w,'p',a,0,a.revision));assert.ok(boardRoad(w,'q',b,0,b.revision))
 assert.ok(advanceRoadCooling(w,a));assert.ok(a.heatLocked);assert.equal(r.coolant,14);assert.ok(r.temp>=115);assert.equal(roadRunning(a),false);assert.equal(roadCoolingFactor(w,a),0)
 const charge=roadElectricalPart(s,a,'battery')!.charge;assert.equal(advanceRoadElectrical(w,a),false);assert.equal(roadElectricalPart(s,a,'battery')!.charge,charge)
 assert.equal(advanceRoadCooling(w,b),false);assert.equal(other.coolant,roadCoolantCapacity(b.kind));assert.ok(other.temp>20);assert.ok(roadRunning(b));const remaining=r.coolant
 for(let n=0;n<12;n++)advanceRoadCooling(w,a);assert.ok(a.heatLocked,'must leave driver seat before cooling latch clears');assert.ok(r.temp<=95);assert.equal(r.coolant,remaining)
 parkRoad(a);assert.ok(leaveRoad(w,'p'));assert.equal(advanceRoadCooling(w,a),false);assert.equal(a.heatLocked,undefined);assert.equal(r.coolant,remaining);assert.ok(roadRunning(b));parkRoad(b);assert.ok(leaveRoad(w,'q'));assert.ok(verify(s))
})
test('Actual open-panel cooling submenu, exact separate physical replace and finite pour, hot/wrong target/stale denied, independent restore',()=>{
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,r=s.roadCooling![a.id],other=s.roadCooling![b.id],old=roadRadiator(s,a)!,oldB=roadRadiator(s,b)!
 old.durability=11;r.coolant=200;r.temp=101;oldB.durability=24;other.coolant=1000
 const van=structuredClone(s.van),equip=structuredClone(s.equipment),electric=structuredClone(s.roadElectrical),wheel=structuredClone(s.roadWheels),brakes=structuredClone(s.roadBrakes)
 grant(w,'p','tools_04');grant(w,'q','tools_04');const donor=grant(w,'p','auto_05'),donorB=grant(w,'q','auto_05'),can=grant(w,'p','camp_07'),canB=grant(w,'q','camp_07');donor.durability=94;donorB.durability=90;can.fluid=fluid('garage_11',1400);canB.fluid=fluid('garage_11',1000);touch(s,can,canB);refresh(w,'p');refresh(w,'q')
 assert.equal(roadElectricalServiceView(w,'p'),undefined);assert.equal(roadCoolingServiceView(w,'p',a),undefined)
 assert.ok(setRoadServicePanel(w,'p',a,a.revision,true));assert.ok(setRoadServicePanel(w,'q',b,b.revision,true));const av=roadElectricalServiceView(w,'p')!.cooling!,bv=roadElectricalServiceView(w,'q')!.cooling!
 assert.ok(av.hot);assert.match(serviceRoadCooling(w,'p',donor,av.replace),/горячий/);assert.match(serviceRoadCooling(w,'p',can,av.pour),/горячий/);assert.equal(can.fluid.ml,1400);assert.equal(r.coolant,200);assert.notEqual(serviceRoadCooling(w,'q',donorB,av.replace),'')
 const page={vehicle:a.id,section:'cooling' as const},menu=()=>quickOptions(w,'p',view(w,'p'),false,page);assert.ok(menu().options.find(x=>x.id==='road-radiator')?.reason?.includes('горячий'));assert.ok(menu().options.find(x=>x.id==='road-coolant-pour')?.reason?.includes('горячий'))
 while(r.temp>=95)advanceRoadCooling(w,a);assert.ok(!menu().options.find(x=>x.id==='road-radiator')?.reason);assert.ok(!menu().options.find(x=>x.id==='road-coolant-pour')?.reason);assert.ok(!view(w,'p').items.some(v=>v.id===old.id))
 assert.equal(serviceRoadCooling(w,'p',donor,av.replace),'');assert.equal(roadRadiator(s,a)!.id,donor.id);assert.equal(rootOf(s,old).kind,'ground');assert.equal(r.coolant,200,'replacement does not refill');assert.equal(roadRadiator(s,b)!.id,oldB.id);assert.notEqual(serviceRoadCooling(w,'p',can,av.pour),'')
 const next=roadElectricalServiceView(w,'p')!.cooling!;assert.equal(serviceRoadCooling(w,'p',can,next.pour),'');assert.equal(r.coolant,1200);assert.equal(can.fluid.ml,400);assert.equal(serviceRoadCooling(w,'p',can,roadElectricalServiceView(w,'p')!.cooling!.pour),'');assert.equal(r.coolant,1600);assert.equal(can.fluid,undefined)
 assert.equal(serviceRoadCooling(w,'q',donorB,bv.replace),'');assert.equal(other.coolant,1000);assert.equal(serviceRoadCooling(w,'q',canB,roadElectricalServiceView(w,'q')!.cooling!.pour),'');assert.equal(other.coolant,2000);assert.equal(roadRadiator(s,b)!.id,donorB.id);assert.equal(roadRadiatorLeakRate(s,a),0);assert.equal(roadRadiatorLeakRate(s,b),0)
 assert.deepEqual(s.van,van);assert.deepEqual(s.equipment,equip);assert.deepEqual(s.roadElectrical,electric);assert.deepEqual(s.roadWheels,wheel);assert.deepEqual(s.roadBrakes,brakes);assert.ok(verify(s))
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(saved.store!.roadCooling,s.roadCooling);assert.ok(verify(saved.store!))
})
