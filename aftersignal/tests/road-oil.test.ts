import test from 'node:test'
import assert from 'node:assert/strict'
import {restore} from '../persistence.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf,fluid,touch} from '../inventory/ledger.ts'
import {commonFrame} from '../inventory/public.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {roadOilKey,roadOilFilter,roadOilCapacity,roadOilHealthy,roadOilLow,roadOilPressure,roadOilFactor,roadOilRead,roadOilFailure,advanceRoadOil,initializeRoadOil,validRoadOil,roadOilLeakRate} from '../worldgen/road-oil.ts'
import {advanceRoadElectrical,roadElectricalPart} from '../worldgen/road-electrical.ts'
import {roadElectricalServiceView} from '../inventory/road-electrical-service.ts'
import {serviceRoadOil,roadOilServiceView} from '../inventory/road-oil-service.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {roadDoorPoint,boardRoad,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadRunning} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
function physical(w:ReturnType<typeof roadElectricalFixture>['world'],id:string){
 grant(w,id,'tools_04');const donor=grant(w,id,'auto_08'),can=grant(w,id,'camp_07'),gasket=grant(w,id,'salvage_14'),lube=grant(w,id,'salvage_16');donor.durability=94;can.fluid=fluid('garage_10',2000);touch(w.store!,can);refresh(w,id);return {donor,can,gasket,lube}
}
test('Actual current fleet 11 protected filter IDs/finite oil and engine health, additive legacy no cargo or component reroll',()=>{
 const {world:w,scene}=roadElectricalFixture(['p','q']),s=w.store!,fleet=w.roadVehicles!;assert.equal(fleet.length,11);assert.ok(validRoadOil(s))
 const ids=new Set<string>(),caps=new Set<number>();for(const v of fleet){const p=roadOilFilter(s,v)!;assert.ok(p&&p.definitionId==='auto_08'&&p.parent===roadOilKey(v.id)&&!ids.has(p.id));ids.add(p.id);const r=s.roadOil![v.id];assert.equal(r.oil,roadOilCapacity(v.kind));caps.add(r.oil);assert.equal(r.engine,100);assert.equal(roadOilPressure(w,v),1);assert.equal(roadOilFactor(w,v),1);assert.equal(roadOilRead(w,v),undefined)}assert.equal(ids.size,11);assert.ok(caps.size>=6)
 const legacy=JSON.parse(JSON.stringify(w)) as typeof w,st=legacy.store!;for(const id of ids)delete st.items[id];for(const v of fleet)delete st.roots[roadOilKey(v.id)];delete st.roadOil
 const oldVan=structuredClone(st.van),oldEq=structuredClone(st.equipment),oldElectrical=structuredClone(st.roadElectrical),oldWheels=structuredClone(st.roadWheels),oldBrakes=structuredClone(st.roadBrakes),oldCooling=structuredClone(st.roadCooling),oldCars=structuredClone(legacy.roadVehicles),oldCargo=Object.fromEntries(Object.entries(st.roots).filter(([id])=>id.endsWith('/cargo')))
 const saved=restore(legacy,w.region,scene),r=saved.store!;assert.deepEqual(saved.roadVehicles,oldCars);assert.deepEqual(r.van,oldVan);assert.deepEqual(r.equipment,oldEq);assert.deepEqual(r.roadElectrical,oldElectrical);assert.deepEqual(r.roadWheels,oldWheels);assert.deepEqual(r.roadBrakes,oldBrakes);assert.deepEqual(r.roadCooling,oldCooling);for(const [id,b] of Object.entries(oldCargo))assert.deepEqual(r.roots[id],b)
 const mount=structuredClone(r.roadOil),n=Object.keys(r.items).length;initializeRoadOil(saved);assert.deepEqual(r.roadOil,mount);assert.equal(Object.keys(r.items).length,n);assert.ok(verify(r))
 const pub=JSON.parse(commonFrame(saved)+'}');assert.ok(!pub.roadOil&&pub.roadVehicles.every((v:{oil?:unknown})=>!v.oil));for(const p of Object.values(mount!))assert.ok(!JSON.stringify(pub).includes('"'+p.part+'"'))
})
test('Actual low oil leak/pressure/wear/stall independent; parked no loss; dry and worn engine cannot restart before service',()=>{
 const {world:w,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,q=w.players.q,r=s.roadOil![a.id],other=s.roadOil![b.id],filter=roadOilFilter(s,a)!
 filter.durability=5;r.oil=roadOilLow(a.kind)+5;r.engine=80;assert.equal(roadOilLeakRate(s,a),24);assert.ok(roadOilPressure(w,a)<.1);assert.ok(roadOilFactor(w,a)<.5);assert.ok(roadOilRead(w,a)?.filterFault&&roadOilRead(w,a)?.lowPressure)
 Object.assign(p,roadDoorPoint(a,0));Object.assign(q,roadDoorPoint(b,0));assert.ok(boardRoad(w,'p',a,0,a.revision));assert.ok(boardRoad(w,'q',b,0,b.revision))
 assert.ok(advanceRoadOil(w,a));assert.ok(a.oilLocked);assert.equal(r.oil,roadOilLow(a.kind)+5-24);assert.ok(r.engine<80);assert.equal(roadRunning(a),false);assert.equal(roadOilFactor(w,a),0)
 const charge=roadElectricalPart(s,a,'battery')!.charge;assert.equal(advanceRoadElectrical(w,a),false);assert.equal(roadElectricalPart(s,a,'battery')!.charge,charge)
 assert.equal(advanceRoadOil(w,b),false);assert.equal(other.oil,roadOilCapacity(b.kind));assert.ok(roadRunning(b));const remaining={...r}
 for(let n=0;n<12;n++)advanceRoadOil(w,a);assert.deepEqual(r,remaining);assert.ok(a.oilLocked)
 parkRoad(a);assert.ok(leaveRoad(w,'p'));assert.equal(a.oilLocked,undefined);Object.assign(p,roadDoorPoint(a,0));assert.ok(!boardRoad(w,'p',a,0,a.revision));assert.equal(roadOilFailure(w,a),'oil');r.oil=roadOilHealthy(a.kind);r.engine=9;assert.equal(roadOilFailure(w,a),'engine');assert.ok(!boardRoad(w,'p',a,0,a.revision));assert.ok(roadRunning(b));parkRoad(b);assert.ok(leaveRoad(w,'q'));assert.ok(verify(s))
})
test('Exact open oil page, physical filter exchange/fluid/engine escape separate, hot/stale/foreign denied; old filter dropped and restore exact',()=>{
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,r=s.roadOil![a.id],other=s.roadOil![b.id],old=roadOilFilter(s,a)!,oldB=roadOilFilter(s,b)!
 old.durability=11;r.oil=100;r.engine=9;oldB.durability=24;other.oil=roadOilHealthy(b.kind)+300;other.engine=72;s.roadCooling![a.id].temp=101
 const van=structuredClone(s.van),equip=structuredClone(s.equipment),electric=structuredClone(s.roadElectrical),wheel=structuredClone(s.roadWheels),brakes=structuredClone(s.roadBrakes),otherCooling=structuredClone(s.roadCooling![b.id]);const pa=physical(w,'p'),pb=physical(w,'q')
 assert.equal(roadOilServiceView(w,'p',a),undefined);assert.ok(setRoadServicePanel(w,'p',a,a.revision,true));assert.ok(setRoadServicePanel(w,'q',b,b.revision,true));const av=roadElectricalServiceView(w,'p')!.oil!,bv=roadElectricalServiceView(w,'q')!.oil!
 assert.ok(av.hot);for(const [v,o] of [[pa.donor,av.replace],[pa.can,av.pour],[pa.gasket,av.repair]] as const)assert.match(serviceRoadOil(w,'p',v,o),/горячий/);assert.notEqual(serviceRoadOil(w,'q',pb.donor,av.replace),'')
 const page={vehicle:a.id,section:'oil' as const},menu=()=>quickOptions(w,'p',view(w,'p'),false,page);assert.ok(menu().options.find(x=>x.id==='road-oil-filter')?.reason?.includes('горячий'));assert.ok(menu().options.find(x=>x.id==='road-oil-pour')?.reason?.includes('горячий'));assert.ok(menu().options.find(x=>x.id==='road-engine-repair')?.reason?.includes('горячий'))
 s.roadCooling![a.id].temp=20;assert.notEqual(serviceRoadOil(w,'p',pa.gasket,av.repair),'');assert.ok(!menu().options.find(x=>x.id==='road-oil-filter')?.reason);assert.ok(!menu().options.find(x=>x.id==='road-oil-pour')?.reason);assert.ok(!view(w,'p').items.some(v=>v.id===old.id))
 assert.equal(serviceRoadOil(w,'p',pa.donor,av.replace),'');assert.equal(roadOilFilter(s,a)!.id,pa.donor.id);assert.equal(rootOf(s,old).kind,'ground');assert.equal(r.oil,100);assert.equal(r.engine,9);assert.equal(roadOilFilter(s,b)!.id,oldB.id);assert.notEqual(serviceRoadOil(w,'p',pa.can,av.pour),'')
 for(let n=0;n<2;n++)assert.equal(serviceRoadOil(w,'p',pa.can,roadElectricalServiceView(w,'p')!.oil!.pour),'');assert.equal(r.oil,2100);assert.equal(pa.can.fluid,undefined);assert.equal(r.engine,9);assert.equal(roadOilFailure(w,a),'engine')
 assert.equal(serviceRoadOil(w,'p',pa.gasket,roadElectricalServiceView(w,'p')!.oil!.repair),'');assert.equal(r.oil,1850);assert.equal(r.engine,23);assert.equal(s.items[pa.gasket.id],undefined);assert.equal(s.items[pa.lube.id],undefined);assert.equal(roadOilFailure(w,a),undefined)
 assert.equal(serviceRoadOil(w,'q',pb.donor,bv.replace),'');const oil=other.oil;assert.equal(serviceRoadOil(w,'q',pb.gasket,roadElectricalServiceView(w,'q')!.oil!.repair),'');assert.equal(other.oil,oil-250);assert.equal(other.engine,85);assert.equal(r.engine,23);assert.equal(roadOilFilter(s,b)!.id,pb.donor.id)
 assert.deepEqual(s.van,van);assert.deepEqual(s.equipment,equip);assert.deepEqual(s.roadElectrical,electric);assert.deepEqual(s.roadWheels,wheel);assert.deepEqual(s.roadBrakes,brakes);assert.deepEqual(s.roadCooling![b.id],otherCooling);assert.ok(verify(s));const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(saved.store!.roadOil,s.roadOil);assert.ok(verify(saved.store!))
})
