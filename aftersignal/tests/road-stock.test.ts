import test from 'node:test'
import assert from 'node:assert/strict'
import {district,interaction} from '../sim.ts'
import {restore} from '../persistence.ts'
import {defaultRules} from '../survival/model.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roadStockBucket,roadStockDraw,roadStockFaults,prepareRoadStock} from '../worldgen/road-stock.ts'
import {roadElectricalPart,roadStartupReason,roadServiceSlots} from '../worldgen/road-electrical.ts'
import {roadOilFailure} from '../worldgen/road-oil.ts'
import {roadFrontGlassPart,roadFrontGlassRead} from '../worldgen/road-front-glass.ts'
import {roadRearGlassPart,roadRearGlassSlots} from '../worldgen/road-rear-glass.ts'
import {roadWindowPart,roadWindowSlots} from '../worldgen/road-windows.ts'
import {roadHeadlightPart,roadLampSides,roadHeadlightRead} from '../worldgen/road-headlights.ts'
import {roadWheelPart} from '../worldgen/road-wheels.ts'
import {wheelSlots} from '../worldgen/van-wheels.ts'
import {tyrePressure} from '../worldgen/tyre-pressure-state.ts'
import {roadDoorPoint,boardRoad,leaveRoad,parkRoad} from '../worldgen/road-control.ts'
import {roadRunning,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {roadElectricalServiceView,serviceRoadElectrical} from '../inventory/road-electrical-service.ts'
import {removeRoadFrontGlass} from '../inventory/road-front-glass-service.ts'
import {verify} from '../inventory/ledger.ts'
import {commonFrame} from '../inventory/public.ts'
import {stockRegions,freshStock,actualStartupFaults,simpleStockFixture,donorStockFixture,stockActors} from './road-stock-fixture.ts'

test('Exact GDD probability boundaries, deterministic disjoint real startup-fault selection, no finite district quota',()=>{
 const buckets=Array.from({length:100},(_,i)=>roadStockBucket(i));assert.deepEqual(['ready','simple','repair','donor','burned'].map(n=>buckets.filter(v=>v===n).length),[12,28,35,20,5]);for(const id of ['road/sedan/1','road/wagon/5','road/minibus/8','road/ambulance/9'])for(const key of stockRegions){const seed=key.slice(0,-4),n=roadStockDraw(seed,id);assert.ok(n>=0&&n<100);assert.equal(n,roadStockDraw(seed,id));const a=roadStockFaults(seed,id,'simple'),b=roadStockFaults(seed,id,'repair');assert.equal(a.length,1);assert.ok(b.length===2||b.length===3);assert.equal(new Set(b).size,b.length);assert.deepEqual(b,roadStockFaults(seed,id,'repair'))}
})
test('Two genuinely bundled mapped districts: only fresh ordinary mounted parts and finite fuel change; actual starter/V17/legacy keys and roots preserved, no reroll after restore',()=>{
 const seen=new Set<string>(),records:unknown[]=[];let story=0
 const exactId=(value:unknown,id:string):boolean=>value===id||!!value&&typeof value==='object'&&Object.entries(value).some(([k,v])=>k===id||exactId(v,id))
 for(const key of stockRegions){const {w,scene}=freshStock(key),s=w.store!,old=district(key,scene),before=old.store!,fleet=w.roadVehicles!,ordinary=fleet.filter(v=>v.id!==w.campaign.convoy?.vehicle),starter=ordinary.find(v=>v.id.endsWith('/1'))??ordinary[0];assert.ok(starter&&old.roadVehicles?.length===fleet.length)
  // Independent worlds have independent ledger seeds/serials. For exact
  // identity and untouched stock use the SAME actual initialized world
  // before/after the new hook, not two separately issued item sequences.
  const legacy=restore(JSON.parse(JSON.stringify(old)),key,scene);assert.deepEqual(legacy.roadVehicles,old.roadVehicles);assert.deepEqual(legacy.store!.roadElectrical,before.roadElectrical);assert.deepEqual(legacy.store!.roadLocks,before.roadLocks);for(const p of old.roadVehicles!)for(const k of roadServiceSlots)assert.deepEqual(roadElectricalPart(legacy.store!,p,k),roadElectricalPart(before,p,k))
  const same=structuredClone(legacy.store!);prepareRoadStock(legacy);const changed=legacy.store!;assert.equal(changed.serial,same.serial);assert.deepEqual(Object.keys(changed.items),Object.keys(same.items));assert.deepEqual(Object.keys(changed.roots),Object.keys(same.roots));assert.deepEqual(changed.roadLocks,same.roadLocks);assert.deepEqual(changed.roadElectrical,same.roadElectrical);assert.deepEqual(changed.roadFrontGlass,same.roadFrontGlass);assert.deepEqual(changed.equipment,same.equipment);assert.deepEqual(changed.van,same.van);for(const [id,p] of Object.entries(same.items)){const q=changed.items[id];assert.equal(q.parent,p.parent);assert.equal(q.definitionId,p.definitionId);assert.equal(q.count,p.count);if(p.keyOwner)assert.deepEqual(q,p)}for(const [id,b] of Object.entries(same.roots))assert.deepEqual(changed.roots[id].contents,b.contents);assert.ok(verify(changed));
  for(const v of fleet){const prior:RoadVehicle=old.roadVehicles!.find(p=>p.id===v.id)!;assert.ok(prior&&prior.x===v.x&&prior.y===v.y&&prior.yaw===v.yaw,'same legal native poses and identities');for(const k of roadServiceSlots){const a=roadElectricalPart(s,v,k)!,b=roadElectricalPart(before,prior,k)!;assert.equal(a.definitionId,b.definitionId);assert.equal(a.parent,b.parent)}const keyItem=s.items[s.roadLocks![v.id]];assert.equal(keyItem.keyOwner,v.id);assert.equal(keyItem.parent,v.id+'/glove')
   if(v.id===w.campaign.convoy?.vehicle){story++;assert.ok(!v.burned&&v.fuelMl===prior.fuelMl&&v.condition===prior.condition&&roadStartupReason(w,v)===''&&roadOilFailure(w,v)===undefined);assert.equal(w.campaign.convoy.rows.length,6);assert.ok(w.campaign.convoy.rows.every(r=>s.items[r.crate].contents.includes(r.payload)));continue}
   const draw=roadStockDraw(w.geo!.seed,v.id),bucket=v===starter?'starter':roadStockBucket(draw);seen.add(bucket);const physical=actualStartupFaults(w,v);records.push({key,id:v.id,draw,bucket,physical,condition:v.condition,engine:s.roadOil![v.id].engine,fuel:v.fuelMl,wheels:s.roadWheels![v.id].looks})
   if(bucket==='starter'||bucket==='ready'){assert.equal(v.condition,prior.condition);assert.equal(v.fuelMl,prior.fuelMl);assert.deepEqual(physical,[]);assert.ok(!v.burned)}
   else if(bucket==='simple'||bucket==='repair'){assert.deepEqual(physical,roadStockFaults(w.geo!.seed,v.id,bucket).slice().sort());assert.equal(v.condition,prior.condition);assert.ok(!v.burned);assert.ok(v.fuelMl===0||roadStartupReason(w,v)||roadOilFailure(w,v))}
   else if(bucket==='donor'){assert.equal(v.condition,28);assert.equal(v.fuelMl,0);assert.equal(roadOilFailure(w,v),'engine');assert.equal(roadElectricalPart(s,v,'battery')!.durability,0);assert.equal(roadFrontGlassPart(s,v)!.durability,100);assert.ok(wheelSlots.every(k=>roadWheelPart(s,v,k)!.durability===100));assert.ok(!v.burned)}
   else {assert.equal(v.burned,true);assert.equal(v.condition,0);assert.equal(v.fuelMl,0);assert.equal(s.roadOil![v.id].engine,0);assert.equal(s.roadCooling![v.id].coolant,0);assert.ok(roadServiceSlots.every(k=>!roadElectricalPart(s,v,k)!.durability));assert.equal(roadFrontGlassPart(s,v)!.durability,0);assert.ok(roadRearGlassSlots(v.kind).every(k=>roadRearGlassPart(s,v,k)!.durability===0));assert.ok(roadWindowSlots(v.kind).every(k=>roadWindowPart(s,v,k)!.durability===0));assert.ok(roadLampSides.every(k=>roadHeadlightPart(s,v,k)!.durability===0));assert.equal(roadHeadlightRead(w,v).lit,0);assert.ok(wheelSlots.every(k=>roadWheelPart(s,v,k)!.durability===0&&tyrePressure(roadWheelPart(s,v,k))===0));assert.deepEqual(s.roadWheels![v.id].looks,[2,2,2,2]);assert.equal(roadRunning(v),false)}
  }
  const publicFrame=JSON.parse(commonFrame(w)+'}');for(const v of fleet)assert.equal(publicFrame.roadVehicles.find((q:{id:string})=>q.id===v.id).burned,v.burned);for(const v of fleet)for(const k of roadServiceSlots)assert.ok(!exactId(publicFrame,roadElectricalPart(s,v,k)!.id),'no actual mounted item identity in common frame')
  const exact=restore(JSON.parse(JSON.stringify(w)),key,scene);assert.ok(verify(exact.store!));assert.deepEqual(exact.roadVehicles,fleet);for(const v of fleet){assert.deepEqual(exact.store!.roadOil![v.id],s.roadOil![v.id]);assert.deepEqual(exact.store!.roadWheels![v.id],s.roadWheels![v.id]);assert.deepEqual(exact.store!.roadElectrical![v.id],s.roadElectrical![v.id])}
  if(fleet.some(v=>v.burned)){const malformed=JSON.parse(JSON.stringify(w));malformed.roadVehicles.find((v:{burned?:true})=>v.burned).burned=false;assert.throws(()=>restore(malformed,key,scene),/след пожара/)}
 }
 assert.deepEqual([...seen].sort(),['burned','donor','ready','repair','simple','starter']);assert.ok(story>0,'actual native scripted V17 must remain independent');const training=buildScene('training'),a=district('training',training,defaultRules('training')),baseline=structuredClone([a.roadVehicles,a.store]);prepareRoadStock(a);assert.deepEqual([a.roadVehicles,a.store],baseline);console.log('ROTLINE_REAL_ROAD_STOCK '+JSON.stringify({records,story}))
})
test('One actual generated simple fault, one real finite boost then normal ignition, genuine useful donor pane and restore',()=>{
 const {w,scene,car,driver,mechanic,kit,battery,initial}=simpleStockFixture(['p','q']),s=w.store!;assert.equal(boardRoad(w,driver,car,0,car.revision),false);assert.equal(battery.charge,10);assert.ok(setRoadServicePanel(w,mechanic,car,car.revision,true));const option=roadElectricalServiceView(w,mechanic)!.boost!;assert.equal(serviceRoadElectrical(w,mechanic,kit,option),'');assert.equal(s.items[kit.id],undefined);assert.equal(battery.charge,10+initial);assert.deepEqual(actualStartupFaults(w,car),[]);assert.ok(boardRoad(w,driver,car,0,car.revision));assert.equal(battery.charge,6+initial);assert.ok(roadRunning(car));parkRoad(car);assert.ok(leaveRoad(w,driver));const donor=donorStockFixture(w,driver),pane=roadFrontGlassPart(s,donor)!;assert.equal(pane.durability,100);assert.equal(removeRoadFrontGlass(w,driver,donor,donor.revision,roadFrontGlassRead(w,donor).generation),'');assert.ok(roadFrontGlassRead(w,donor).missing&&s.items[pane.id]===pane&&s.roots[pane.parent].kind==='ground');assert.equal(roadOilFailure(w,donor),'engine');assert.ok(verify(s));const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(roadElectricalPart(restored.store!,car,'battery')!.charge,6+initial);assert.ok(!roadFrontGlassPart(restored.store!,donor)&&restored.store!.items[pane.id].durability===100);assert.ok(verify(restored.store!));console.log('ROTLINE_REAL_ROAD_STOCK_SERVICE '+JSON.stringify({car:car.id,boost:initial,before:10,after:10+initial,afterIgnition:6+initial,kit:kit.id,donor:donor.id,pane:pane.id,physicalGround:pane.parent}))
})
