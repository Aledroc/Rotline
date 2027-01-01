import test from 'node:test'
import assert from 'node:assert/strict'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {restore} from '../persistence.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {roadElectricalPart,roadElectricalKey,roadStartupReason,roadFeedFactor,roadElectricalRead,initializeRoadFeed,advanceRoadFeed,advanceRoadElectrical} from '../worldgen/road-electrical.ts'
import {feedSlots,feedDef,vanFeedPart,vanFeedRead,vanFeedFactor,advanceVanFeed,initializeVanFeed} from '../worldgen/engine-feed.ts'
import {roadElectricalServiceView,serviceRoadElectrical} from '../inventory/road-electrical-service.ts'
import {roadWorkshopRows} from '../hud/road-workshop.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {roadDoorPoint,boardRoad,leaveRoad,driveRoad,parkRoad} from '../worldgen/road-control.ts'
import {roadRunning} from '../worldgen/road-vehicle-state.ts'
import {boardVan,leaveVan,driveVan} from '../worldgen/van-control.ts'
import {batteryPart,advanceVanElectrical} from '../worldgen/van-electrical.ts'
import {burnVanFuel} from '../worldgen/van-resources.ts'
import {vanHoodGeneration,setVanHood} from '../inventory/van-hood.ts'
import {vanFeedToken,serviceVanFeed} from '../inventory/van-feed-service.ts'
import {vehicleWorkshopView} from '../inventory/van-workshop-view.ts'
import {garage} from '../inventory/service.ts'
import {commonFrame} from '../inventory/public.ts'
test('12 body feed parts additive, old optional original van plugs preserved exact and no existing road core identity or stock mutation',()=>{
 const {world:w,scene}=roadElectricalFixture(['p','q']),s=w.store!,ids=new Set<string>();for(const v of w.roadVehicles!)for(const k of feedSlots){const x=roadElectricalPart(s,v,k)!;assert.ok(x&&x.durability===100&&!ids.has(x.id)&&rootOf(s,x).kind==='installed');ids.add(x.id)}
 for(const k of feedSlots){const x=vanFeedPart(s,k)!;assert.ok(x&&x.durability===100&&!ids.has(x.id));ids.add(x.id)}assert.equal(ids.size,24)
 const old=JSON.parse(JSON.stringify(w)),st=old.store,prior=Object.values(s.roadElectrical!).flatMap(r=>[r.battery,r.starter,r.belt]).map(id=>[id,structuredClone(s.items[id])] as const),oldPlugs=vanFeedPart(s,'plugs')!,oldPump=vanFeedPart(s,'pump')!;delete st.van.feedGeneration;delete st.equipment.auto_09;delete st.items[oldPump.id];st.roots['van/installed'].contents=st.roots['van/installed'].contents.filter((id:string)=>id!==oldPump.id);st.items[oldPlugs.id].durability=78
 for(const v of w.roadVehicles!){const a=st.roadElectrical[v.id],remove=[a.plugs,a.pump,a.airFilter];delete st.items[a.airFilter];delete a.airFilter;for(const k of feedSlots){delete st.items[a[k]];delete a[k]}st.roots[roadElectricalKey(v.id)].contents=st.roots[roadElectricalKey(v.id)].contents.filter((id:string)=>!remove.includes(id))}
 const n=Object.keys(st.items).length,legacyPlugs=structuredClone(st.items[oldPlugs.id]),headlights=structuredClone(st.roadHeadlights),originalVan=structuredClone(st.van.headlights)
 const r=restore(old,w.region,scene),rs=r.store!;assert.equal(Object.keys(rs.items).length,n+34);assert.deepEqual(rs.items[oldPlugs.id],legacyPlugs);assert.equal(vanFeedPart(rs,'plugs')!.id,oldPlugs.id);assert.equal(vanFeedPart(rs,'pump')!.durability,100);for(const [id,x] of prior)assert.deepEqual(rs.items[id],x);assert.deepEqual(rs.roadHeadlights,headlights);assert.deepEqual(rs.van.headlights,originalVan);assert.ok(r.roadVehicles!.every(v=>roadStartupReason(r,v)===''&&roadFeedFactor(r,v)===1))
 const exact=JSON.stringify(rs);initializeRoadFeed(r);initializeVanFeed(r);assert.equal(JSON.stringify(rs),exact);assert.ok(verify(rs));const pub=JSON.parse(commonFrame(r)+'}');assert.ok(pub.roadVehicles.every((v:{electrical?:unknown})=>!v.electrical))
})
test('real road ignition no-start, pump weak traction and actual running stall, physically distinct repairs',()=>{
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,q=w.players.q,oldA=roadElectricalPart(s,a,'plugs')!,oldB=roadElectricalPart(s,b,'pump')!,batteryA=roadElectricalPart(s,a,'battery')!,batteryB=roadElectricalPart(s,b,'battery')!,van=structuredClone(s.van)
 oldA.durability=8;oldB.durability=15.001
 Object.assign(p,roadDoorPoint(a,0));const initial=batteryA.charge;assert.match(roadStartupReason(w,a),/свечи/);assert.ok(!boardRoad(w,'p',a,0,a.revision));assert.equal(batteryA.charge,initial);assert.equal(roadElectricalRead(w,b)?.feedWeak,true);assert.ok(roadFeedFactor(w,b)>.23&&roadFeedFactor(w,b)<.24)
 Object.assign(q,roadDoorPoint(b,0));assert.ok(boardRoad(w,'q',b,0,b.revision));assert.ok(roadRunning(b));assert.equal(advanceRoadFeed(w,b),true);assert.ok(b.feedLocked&&!roadRunning(b));const fuel=b.fuelMl,charge=batteryB.charge,prior={x:b.x,y:b.y};driveRoad(w,'q',b,g.input,undefined,20);assert.deepEqual({x:b.x,y:b.y},prior);assert.equal(b.fuelMl,fuel);assert.equal(advanceRoadElectrical(w,b),false);assert.equal(batteryB.charge,charge);assert.ok(leaveRoad(w,'q'))
 for(const [id,c,slot,old,cond] of [['p',f,'plugs',oldA,94],['q',g,'pump',oldB,91]] as const){Object.assign(w.players[id],c.service);assert.ok(setRoadServicePanel(w,id,c.v,c.v.revision,true));const v=roadElectricalServiceView(w,id)!,row=v.rows.find(r=>r.slot===slot)!;assert.ok(roadWorkshopRows(c.v,v).some(r=>r.key===slot&&r.value===Math.floor(old.durability)));grant(w,id,'tools_04');const donor=grant(w,id,feedDef[slot]);donor.durability=cond;refresh(w,id);assert.notEqual(serviceRoadElectrical(w,id==='p'?'q':'p',donor,row.option),'');s.roadCooling![c.v.id].temp=97;assert.match(serviceRoadElectrical(w,id,donor,row.option),/горячий/);s.roadCooling![c.v.id].temp=20;assert.equal(serviceRoadElectrical(w,id,donor,row.option),'');assert.equal(roadElectricalPart(s,c.v,slot)!.id,donor.id);assert.equal(rootOf(s,old).kind,'ground');assert.equal(roadFeedFactor(w,c.v),1);assert.notEqual(serviceRoadElectrical(w,id,donor,row.option),'');Object.assign(w.players[id],roadDoorPoint(c.v,0));assert.ok(boardRoad(w,id,c.v,0,c.v.revision));assert.ok(roadRunning(c.v));parkRoad(c.v);assert.ok(leaveRoad(w,id))}
 assert.deepEqual(s.van,van);const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(r.store!.roadElectrical,s.roadElectrical);assert.ok(verify(r.store!));console.log('Real road plugs no-start, pump15.001% limits traction then stalls; after actual 94/91 donor, both drive-ready.')
})
test('original van actual pump/no-start and running plug stall, exact shared open-hood physical repair, legacy charge untouched on rejected startup',()=>{
 const {world:w,scene,handle,left}=vanHeadlightFixture(['p','q']),s=w.store!,p=w.players.p,pump=vanFeedPart(s,'pump')!,plugs=vanFeedPart(s,'plugs')!,b=batteryPart(w)!,charge=b.charge
 pump.durability=8;assert.equal(vanFeedRead(w).feedFault,'pump');assert.ok(!boardVan(w,'p'));assert.equal(b.charge,charge);Object.assign(p,left);const tool=grant(w,'p','tools_04'),donor=grant(w,'p','auto_09');donor.durability=91;refresh(w,'p');assert.match(garage(w,'p',donor)!,/капот/);assert.notEqual(serviceVanFeed(w,'p',donor,vanFeedToken(w,'pump')),'');assert.ok(setVanHood(w,'p',true,vanHoodGeneration(w)));const token=vanFeedToken(w,'pump');assert.equal(serviceVanFeed(w,'p',donor,token),'');assert.equal(rootOf(s,pump).kind,'ground');assert.equal(vanFeedPart(s,'pump')!.id,donor.id);assert.notEqual(serviceVanFeed(w,'p',donor,token),'')
 plugs.durability=15.001;assert.ok(vanFeedFactor(w)<.24);Object.assign(p,handle);assert.ok(boardVan(w,'p'));assert.ok(advanceVanFeed(w));assert.ok(s.van.feedLocked);const fuel=s.van.fuel,held=b.charge;assert.equal(burnVanFuel(w,5,20),false);assert.equal(advanceVanElectrical(w),false);assert.equal(b.charge,held);assert.equal(s.van.fuel,fuel);assert.ok(leaveVan(w,'p'));Object.assign(p,left);assert.ok(setVanHood(w,'p',true,vanHoodGeneration(w)));const other=grant(w,'p','auto_02');other.durability=94;refresh(w,'p');assert.equal(serviceVanFeed(w,'p',other,vanFeedToken(w,'plugs')),'');assert.equal(rootOf(s,plugs).kind,'ground');assert.equal(vanFeedFactor(w),1)
 assert.ok(donor.durability<91&&donor.durability>90.98,'actual brief physical pump wear before plug stall');const report=vehicleWorkshopView(w,'p')!;assert.equal(report.rows.find(x=>x.key==='auto_02')!.value,94);assert.equal(report.rows.find(x=>x.key==='auto_09')!.value,Math.floor(donor.durability));assert.equal(report.rows.length,29);Object.assign(p,handle);assert.ok(boardVan(w,'p'));assert.ok(leaveVan(w,'p'));const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(r.store!.equipment.auto_02,other.id);assert.equal(r.store!.equipment.auto_09,donor.id);assert.ok(verify(r.store!))
})
