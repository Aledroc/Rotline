import test from 'node:test'
import assert from 'node:assert/strict'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {startupDebit,failedCrankDebit,alternatorGain} from '../worldgen/vehicle-energy-spec.ts'
import {tickHour} from '../inventory/catalog.ts'
import {roadLampDrain} from '../worldgen/road-headlights.ts'
import {boardRoad,leaveRoad,roadCrankPrompt,roadDoorPoint} from '../worldgen/road-control.ts'
import {boardVan,leaveVan,vanCrankPrompt} from '../worldgen/van-control.ts'
import {roadElectricalPart,advanceRoadElectrical} from '../worldgen/road-electrical.ts'
import {batteryPart,advanceVanElectrical,vanCrankGeneration} from '../worldgen/van-electrical.ts'
import {vanFeedPart} from '../worldgen/engine-feed.ts'
import {matchesPrimaryContext,action} from '../sim.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {restore} from '../persistence.ts'
import {verify} from '../inventory/ledger.ts'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)
test('GDD physical road crank: denied E free, explicit failed attempt exactly2, duplicate/stale/remote free, actual successful4 and rate6',()=>{
 close(startupDebit,4);close(failedCrankDebit,2);close(alternatorGain*(tickHour/4/20),6);close(roadLampDrain*2*(tickHour/4/20),4)
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,q=w.players.q,ba=roadElectricalPart(s,a,'battery')!,bb=roadElectricalPart(s,b,'battery')!,st=roadElectricalPart(s,a,'starter')!,belt=roadElectricalPart(s,b,'belt')!,pup=roadElectricalPart(s,a,'pump')!
 pup.durability=8;ba.charge=80;bb.charge=40;belt.durability=100
 Object.assign(p,roadDoorPoint(a,0));Object.assign(q,roadDoorPoint(b,0))
 const stBefore=st.durability,otherCharge=bb.charge,fuel=a.fuelMl,rev=a.revision,at=roadCrankPrompt(w,'p')!
 assert.ok(at&&matchesPrimaryContext(w,'p',at.context));assert.ok(!matchesPrimaryContext(w,'q',at.context));assert.equal(quickOptions(w,'p',view(w,'p'),false).options.find(r=>r.id==='road-crank')?.action?.kind,'vehicle');assert.ok(!roadCrankPrompt(w,'q'));assert.ok(!boardRoad(w,'p',a,0,a.revision));assert.equal(ba.charge,80)
 assert.notEqual(action(w,'q','KeyE',{x:0,y:0},false,undefined,Math.random,undefined,at.context),true);assert.equal(bb.charge,otherCharge);assert.equal(ba.charge,80)
 action(w,'p','KeyE',{x:0,y:0},false,undefined,Math.random,undefined,at.context);assert.equal(ba.charge,78);assert.equal(st.durability,stBefore-.40);assert.equal(a.revision,rev+1);assert.equal(a.fuelMl,fuel);assert.ok(!a.driver&&!a.speed);assert.ok(w.events.some(e=>e.type==='motorStall'));assert.ok(!matchesPrimaryContext(w,'p',at.context));assert.equal(at.run(),false);assert.equal(ba.charge,78)
 // Ineligible low battery / failed starter cannot crank.
 const newer=roadCrankPrompt(w,'p')!;ba.charge=14;assert.ok(!roadCrankPrompt(w,'p'));assert.equal(newer.run(),false);assert.equal(ba.charge,14);ba.charge=78;st.durability=8;assert.ok(!roadCrankPrompt(w,'p'));st.durability=70
 assert.ok(boardRoad(w,'q',b,0,b.revision));close(bb.charge,otherCharge-4);const start=bb.charge;let expected=start
 for(let i=0;i<75;i++){expected+=alternatorGain*Math.max(.25,belt.durability/100);assert.equal(advanceRoadElectrical(w,b),false)}
 close(bb.charge,expected);assert.ok(bb.charge-start>11.98&&bb.charge-start<=12);assert.equal(ba.charge,78);assert.ok(leaveRoad(w,'q'))
 const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(r.store!.items[ba.id].charge,78);close(r.store!.items[bb.id].charge,bb.charge);assert.ok(verify(r.store!));console.log('Road explicit failed 80→78, successful 40→36, 75 healthy seconds gained',bb.charge-start,'(base exact12, real belt wear).')
})
test('GDD original van explicit failed2, stale free and real successful4, healthy alternator and unchanged parked lamp draw',()=>{
 const {world:w,scene,handle,left}=vanHeadlightFixture(['p','q']),s=w.store!,p=w.players.p,b=batteryPart(w)!,st=s.items[s.equipment.auto_04],belt=s.items[s.equipment.auto_03],pump=vanFeedPart(s,'pump')!
 pump.durability=8;b.charge=80;belt.durability=100;const oldFuel=s.van.fuel,oldStarter=st.durability,at=vanCrankPrompt(w,'p')!;assert.ok(at&&matchesPrimaryContext(w,'p',at.context));assert.ok(!matchesPrimaryContext(w,'q',at.context))
 assert.ok(!boardVan(w,'p'));assert.equal(b.charge,80);action(w,'p','KeyE',{x:0,y:0},false,undefined,Math.random,undefined,at.context);assert.equal(b.charge,78);close(st.durability,oldStarter-.4);assert.equal(vanCrankGeneration(w),1);assert.equal(s.van.fuel,oldFuel);assert.ok(!w.driver);assert.ok(!matchesPrimaryContext(w,'p',at.context));assert.equal(at.run(),false);assert.equal(b.charge,78)
 Object.assign(p,left);assert.ok(!vanCrankPrompt(w,'p'));Object.assign(p,handle);pump.durability=100;assert.ok(!vanCrankPrompt(w,'p'));b.charge=40;assert.ok(boardVan(w,'p'));close(b.charge,36)
 const start=b.charge;let expected=start
 for(let i=0;i<75;i++){expected+=alternatorGain*Math.max(.25,belt.durability/100);assert.equal(advanceVanElectrical(w),false)}
 close(b.charge,expected);assert.ok(b.charge-start>11.98&&b.charge-start<=12);assert.ok(leaveVan(w,'p'))
 const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(vanCrankGeneration(r),1);close(batteryPart(r)!.charge,b.charge);assert.ok(verify(r.store!));console.log('Original van actual failed 80→78, success40→36 and 75 seconds gain',b.charge-start,'; exact restart.')
})
