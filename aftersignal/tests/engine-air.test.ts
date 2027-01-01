import test from 'node:test'
import assert from 'node:assert/strict'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {airDeficit,fanHeatPenalty,intakeFuel,intakeTraction} from '../worldgen/engine-air-spec.ts'
import {vanAirPart,vanIntakeDeficit,initializeVanAir} from '../worldgen/engine-air.ts'
import {roadFan,roadRadiator,roadCoolingKey,initializeRoadFans,advanceRoadCooling,roadCoolingRead} from '../worldgen/road-cooling.ts'
import {roadElectricalPart,roadElectricalKey,initializeRoadIntake,roadIntakeDeficit,roadElectricalRead,roadStartupReason} from '../worldgen/road-electrical.ts'
import {boardRoad,leaveRoad,roadDoorPoint,parkRoad,driveRoad} from '../worldgen/road-control.ts'
import {boardVan,leaveVan} from '../worldgen/van-control.ts'
import {advanceVanCooling} from '../worldgen/van-cooling.ts'
import {vanSpeedLimit,burnVanFuel} from '../worldgen/van-resources.ts'
import {serviceRoadCooling,roadCoolingServiceView} from '../inventory/road-cooling-service.ts'
import {serviceRoadElectrical,roadElectricalServiceView} from '../inventory/road-electrical-service.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {vanAirToken,serviceVanAir} from '../inventory/van-air-service.ts'
import {vanHoodGeneration,setVanHood} from '../inventory/van-hood.ts'
import {inspectVanCooling,inspectVanStartingGear} from '../inventory/van-workshop.ts'
import {vanFeedPart} from '../worldgen/engine-feed.ts'
import {vehicleWorkshopView} from '../inventory/van-workshop-view.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)
test('24 independent new fan/intake mounted parts; exact old optional van air donor and all previous mounted parts preserved',()=>{
 const {world:w,scene}=roadElectricalFixture(['p','q']),s=w.store!,ids=new Set<string>()
 for(const v of w.roadVehicles!)for(const p of [roadFan(s,v),roadElectricalPart(s,v,'airFilter')]){assert.ok(p&&p.durability===100&&!ids.has(p.id)&&rootOf(s,p).kind==='installed');ids.add(p.id)}
 for(const k of ['fan','airFilter'] as const){const p=vanAirPart(s,k)!;assert.ok(p&&p.durability===100&&!ids.has(p.id));ids.add(p.id)}assert.equal(ids.size,24)
 const old=JSON.parse(JSON.stringify(w)),st=old.store,prior=Object.values(s.roadElectrical!).flatMap(r=>[r.battery,r.starter,r.belt,r.plugs!,r.pump!]).concat(Object.values(s.roadCooling!).map(r=>r.part)).map(id=>[id,structuredClone(s.items[id])] as const),oldFan=vanAirPart(s,'fan')!,oldAir=vanAirPart(s,'airFilter')!
 delete st.van.airGeneration;delete st.equipment.auto_06;delete st.items[oldFan.id];st.roots['van/installed'].contents=st.roots['van/installed'].contents.filter((id:string)=>id!==oldFan.id);st.items[oldAir.id].durability=78
 for(const v of w.roadVehicles!){const c=st.roadCooling[v.id],e=st.roadElectrical[v.id],a=e.airFilter,f=c.fan;delete st.items[f];delete st.items[a];delete c.fan;delete e.airFilter;st.roots[roadCoolingKey(v.id)].contents=st.roots[roadCoolingKey(v.id)].contents.filter((id:string)=>id!==f);st.roots[roadElectricalKey(v.id)].contents=st.roots[roadElectricalKey(v.id)].contents.filter((id:string)=>id!==a)}
 const n=Object.keys(st.items).length,legacyAir=structuredClone(st.items[oldAir.id]),headlights=structuredClone(st.roadHeadlights),originalVan=structuredClone(st.van.headlights)
 const r=restore(old,w.region,scene),rs=r.store!;assert.equal(Object.keys(rs.items).length,n+23);assert.deepEqual(rs.items[oldAir.id],legacyAir);assert.equal(vanAirPart(rs,'airFilter')!.id,oldAir.id);assert.equal(vanAirPart(rs,'fan')!.durability,100);for(const [id,x] of prior)assert.deepEqual(rs.items[id],x);assert.deepEqual(rs.roadHeadlights,headlights);assert.deepEqual(rs.van.headlights,originalVan);assert.ok(r.roadVehicles!.every(v=>roadStartupReason(r,v)===''&&roadIntakeDeficit(r,v)===0&&!roadCoolingRead(r,v)))
 const exact=JSON.stringify(rs);initializeRoadFans(r);initializeRoadIntake(r);initializeVanAir(r);assert.equal(JSON.stringify(rs),exact);assert.ok(verify(rs));close(fanHeatPenalty(100,0),0);close(fanHeatPenalty(0,6),0);close(intakeTraction(0),1);close(intakeFuel(0),1)
})
test('actual fan failure heats running stationary but not airflow; actual damaged air filter reduces power without start lock, uses extra finite fuel, repairs independent',()=>{
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,q=w.players.q,fan=roadFan(s,a)!,filter=roadElectricalPart(s,b,'airFilter')!,rad=roadRadiator(s,a)!,ar=s.roadCooling![a.id],br=s.roadCooling![b.id],orig=structuredClone(s.van)
 fan.durability=0;filter.durability=20;Object.assign(p,roadDoorPoint(a,0));Object.assign(q,roadDoorPoint(b,0));assert.equal(roadStartupReason(w,b),'');assert.ok(roadElectricalRead(w,b)?.airWeak);assert.ok(boardRoad(w,'p',a,0,a.revision));assert.ok(boardRoad(w,'q',b,0,b.revision))
 ar.temp=100;const coolant=ar.coolant;assert.equal(advanceRoadCooling(w,a),false);assert.equal(ar.temp,101.7);ar.temp=100;a.speed=6;assert.equal(advanceRoadCooling(w,a),false);assert.equal(ar.temp,98.3);a.speed=0;ar.temp=105;for(let i=0;i<10&&!a.heatLocked;i++)advanceRoadCooling(w,a);assert.ok(a.heatLocked&&ar.temp>=115);assert.equal(ar.coolant,coolant);assert.equal(roadRadiator(s,a)!.id,rad.id);assert.ok(!b.heatLocked&&br.temp<100)
 parkRoad(a);assert.ok(leaveRoad(w,'p'));Object.assign(p,f.service);assert.ok(setRoadServicePanel(w,'p',a,a.revision,true));grant(w,'p','tools_04');const donor=grant(w,'p','auto_06');donor.durability=94;refresh(w,'p');const initial=roadCoolingServiceView(w,'p',a)!;assert.match(serviceRoadCooling(w,'p',donor,initial.replaceFan),/горячий/);for(let i=0;i<16;i++)advanceRoadCooling(w,a);assert.ok(ar.temp<95&&!a.heatLocked);assert.equal(serviceRoadCooling(w,'p',donor,roadCoolingServiceView(w,'p',a)!.replaceFan),'');assert.equal(roadFan(s,a)!.id,donor.id);assert.equal(rootOf(s,fan).kind,'ground');assert.equal(ar.coolant,coolant)
 const deficit=roadIntakeDeficit(w,b);close(deficit,airDeficit(20));assert.ok(intakeTraction(deficit)<.65&&intakeFuel(deficit)>1.34)
 // Actual same-model idle fuel increments, including the fractional durable remainder.
 const before=b.fuelMl-(b.fuelRemainder??0);for(let i=0;i<100;i++)driveRoad(w,'q',b,{x:0,y:0},undefined,20);const weak=before-(b.fuelMl-(b.fuelRemainder??0));parkRoad(b);assert.ok(leaveRoad(w,'q'));Object.assign(q,g.service);assert.ok(setRoadServicePanel(w,'q',b,b.revision,true));grant(w,'q','tools_04');const spare=grant(w,'q','auto_07');spare.durability=91;refresh(w,'q');const row=roadElectricalServiceView(w,'q')!.rows.find(r=>r.slot==='airFilter')!;assert.equal(serviceRoadElectrical(w,'q',spare,row.option),'');assert.equal(rootOf(s,filter).kind,'ground');assert.equal(roadElectricalPart(s,b,'airFilter')!.id,spare.id);assert.equal(roadIntakeDeficit(w,b),0)
 const menu=quickOptions(w,'q',view(w,'q'),false,{vehicle:b.id,section:'cooling'});assert.deepEqual(menu.options.map(x=>x.id),['road-service-back','road-radiator','road-fan','road-airFilter','road-coolant-pour'])
 Object.assign(q,roadDoorPoint(b,0));assert.ok(boardRoad(w,'q',b,0,b.revision));const healthyBefore=b.fuelMl-(b.fuelRemainder??0);for(let i=0;i<100;i++)driveRoad(w,'q',b,{x:0,y:0},undefined,20);const healthy=healthyBefore-(b.fuelMl-(b.fuelRemainder??0));close(weak/healthy,intakeFuel(deficit));assert.ok(weak>healthy);parkRoad(b);assert.ok(leaveRoad(w,'q'));assert.deepEqual(s.van,orig);const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(restored.store!.roadCooling,s.roadCooling);assert.deepEqual(restored.store!.roadElectrical,s.roadElectrical);assert.ok(verify(restored.store!));console.log('Real fan idle100→101.7, moving airflow100→98.3. Physical intake same idle fuel',weak,'→',healthy,'after91% donor.')
})
test('Original van actual fan airflow and intake finite fuel; truthful old diagnosis and exact open hood service without fake no-start',()=>{
 const {world:w,scene,handle,left}=vanHeadlightFixture(['p','q']),s=w.store!,p=w.players.p,fan=vanAirPart(s,'fan')!,filter=vanAirPart(s,'airFilter')!,coolant=s.van.coolant
 fan.durability=0;filter.durability=20;assert.ok(boardVan(w,'p'));s.van.engineTemp=100;assert.equal(advanceVanCooling(w),false);assert.equal(s.van.engineTemp,101.7);s.van.engineTemp=100;w.sites[1].speed=6;assert.equal(advanceVanCooling(w),false);assert.equal(s.van.engineTemp,98.3);w.sites[1].speed=0;s.van.engineTemp=105;for(let i=0;i<10&&!s.van.heatLocked;i++)advanceVanCooling(w);assert.ok(s.van.heatLocked);assert.equal(s.van.coolant,coolant);assert.ok(leaveVan(w,'p'));Object.assign(p,left);assert.ok(setVanHood(w,'p',true,vanHoodGeneration(w)))
 vanFeedPart(s,'pump')!.durability=8;inspectVanStartingGear(w,'p',false);assert.match(p.notice!.text,/Нет подачи топлива/);assert.match(p.notice!.text,/фильтр загрязнён/);assert.ok(!p.notice!.text.includes('Пусковые узлы исправны'));vanFeedPart(s,'pump')!.durability=100;inspectVanCooling(w,'p');assert.match(p.notice!.text,/Слабый вентилятор/)
 grant(w,'p','tools_04');const donors=[grant(w,'p','auto_06'),grant(w,'p','auto_07')];donors[0].durability=94;donors[1].durability=91;refresh(w,'p');assert.match(serviceVanAir(w,'p',donors[0],vanAirToken(w,'fan')),/горячий/);for(let i=0;i<16;i++)advanceVanCooling(w);assert.ok(!s.van.heatLocked);assert.equal(serviceVanAir(w,'p',donors[0],vanAirToken(w,'fan')),'');assert.equal(rootOf(s,fan).kind,'ground');assert.equal(vanAirPart(s,'fan')!.id,donors[0].id);assert.equal(s.van.coolant,coolant)
 const report=vehicleWorkshopView(w,'p')!;assert.equal(report.rows.length,29);assert.equal(report.rows.find(r=>r.key==='auto_06')!.value,94);assert.equal(report.rows.find(r=>r.key==='auto_07')!.value,20)
 Object.assign(p,handle);assert.ok(boardVan(w,'p'));const d=vanIntakeDeficit(w);assert.ok(vanSpeedLimit(w,10)<6.5);const before=s.van.fuel-(s.van.fuelRemainder??0);for(let i=0;i<100;i++)burnVanFuel(w,0,20);const weak=before-(s.van.fuel-(s.van.fuelRemainder??0));assert.ok(leaveVan(w,'p'));Object.assign(p,left);assert.ok(setVanHood(w,'p',true,vanHoodGeneration(w)));assert.equal(serviceVanAir(w,'p',donors[1],vanAirToken(w,'airFilter')),'');assert.equal(rootOf(s,filter).kind,'ground');assert.equal(vanAirPart(s,'airFilter')!.id,donors[1].id)
 Object.assign(p,handle);assert.ok(boardVan(w,'p'));const healthyBefore=s.van.fuel-(s.van.fuelRemainder??0);for(let i=0;i<100;i++)burnVanFuel(w,0,20);const healthy=healthyBefore-(s.van.fuel-(s.van.fuelRemainder??0));close(weak/healthy,intakeFuel(d));close(vanIntakeDeficit(w),0);assert.ok(leaveVan(w,'p'));const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(r.store!.equipment.auto_06,donors[0].id);assert.equal(r.store!.equipment.auto_07,donors[1].id);assert.ok(verify(r.store!))
})
