import test from 'node:test'
import assert from 'node:assert/strict'
import {restore} from '../persistence.ts'
import {grant} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {view} from '../inventory/access.ts'
import {commonFrame} from '../inventory/public.ts'
import {initializeRoadElectrical,validRoadElectrical,roadElectricalKey,roadElectricalPart,roadElectricalRead,roadStartupReason,advanceRoadElectrical,roadElectricalSlots} from '../worldgen/road-electrical.ts'
import {roadElectricalServiceView,serviceRoadElectrical,roadCabService} from '../inventory/road-electrical-service.ts'
import {roadDoorPoint,boardRoad,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadRunning} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
test('Actual current fleet all independent mounted parts; old saves additive and drive-ready, cargo and original van exact, no duplicate migration',()=>{
 const {world:w,scene}=roadElectricalFixture(['p','q']),s=w.store!,vehicles=w.roadVehicles!;assert.equal(vehicles.length,11)
 assert.ok(validRoadElectrical(s));assert.equal(Object.keys(s.roadElectrical!).length,11)
 const ids=new Set<string>();for(const v of vehicles){for(const k of roadElectricalSlots){const p=roadElectricalPart(s,v,k)!;assert.ok(p&&p.parent===roadElectricalKey(v.id)&&!ids.has(p.id));ids.add(p.id)}assert.equal(roadStartupReason(w,v),'')}
 assert.equal(ids.size,33)
 const legacy=JSON.parse(JSON.stringify(w)) as typeof w,st=legacy.store!
 for(const id of ids)delete st.items[id];for(const v of vehicles)delete st.roots[roadElectricalKey(v.id)];delete st.roadElectrical
 const originalVan=structuredClone(st.van),equip=structuredClone(st.equipment),cargo=Object.fromEntries(Object.entries(st.roots).filter(([id])=>id.endsWith('/cargo'))),previous=structuredClone(legacy.roadVehicles)
 const loaded=restore(legacy,w.region,scene),r=loaded.store!;assert.ok(verify(r));assert.deepEqual(r.van,originalVan);assert.deepEqual(r.equipment,equip);assert.deepEqual(loaded.roadVehicles,previous)
 for(const [key,root] of Object.entries(cargo))assert.deepEqual(r.roots[key],root)
 const installed=structuredClone(r.roadElectrical),roots=Object.keys(r.roots).length,items=Object.keys(r.items).length;initializeRoadElectrical(loaded);assert.deepEqual(r.roadElectrical,installed);assert.equal(Object.keys(r.roots).length,roots);assert.equal(Object.keys(r.items).length,items)
 assert.ok(loaded.roadVehicles!.every(v=>roadStartupReason(loaded,v)===''))
 const publicFrame=JSON.parse(commonFrame(loaded)+'}');assert.ok(!publicFrame.store&&!publicFrame.roadElectrical);assert.ok(loaded.roadVehicles!.every(v=>!publicFrame.roadVehicles.find((q:{id:string})=>q.id===v.id)?.electrical));for(const p of Object.values(installed!))assert.ok(!JSON.stringify(publicFrame).includes(p.battery))
})
test('Different physical nose vs cab-side service, exact private lookup, actual atomic donor/battery starter and stale revision, independent van/cargo',()=>{
 const {world:w,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v
 assert.equal(roadCabService(a),false);assert.equal(roadCabService(b),true)
 const oldB=roadElectricalPart(s,a,'battery')!,oldS=roadElectricalPart(s,b,'starter')!;oldB.charge=3;oldS.durability=7
 const beforeVan=structuredClone(s.van),beforeEquip=structuredClone(s.equipment),byId=structuredClone(s.roadElectrical![b.id]);assert.match(roadStartupReason(w,a),/АКБ/);assert.match(roadStartupReason(w,b),/стартер/)
 const av=roadElectricalServiceView(w,'p')!,bv=roadElectricalServiceView(w,'q')!;assert.equal(av.vehicle,a.id);assert.equal(av.access,'nose');assert.equal(bv.vehicle,b.id);assert.equal(bv.access,'cab-side');assert.equal(view(w,'p').roadService?.vehicle,a.id);assert.ok(!view(w,'p').items.some(v=>v.id===oldB.id||v.id===oldS.id))
 grant(w,'p','tools_04');grant(w,'q','tools_04');const donor=grant(w,'p','auto_01');donor.charge=77;donor.durability=90;const spare=grant(w,'q','auto_04');spare.durability=91
 const at=av.rows.find(r=>r.slot==='battery')!.option,bt=bv.rows.find(r=>r.slot==='starter')!.option
 assert.notEqual(serviceRoadElectrical(w,'q',spare,at),'');assert.equal(serviceRoadElectrical(w,'p',donor,at),'');assert.equal(roadElectricalPart(s,a,'battery')!.id,donor.id);assert.equal(s.roots[oldB.parent].kind,'ground');assert.deepEqual(s.roadElectrical![b.id],byId);assert.notEqual(serviceRoadElectrical(w,'p',donor,at),'')
 assert.equal(serviceRoadElectrical(w,'q',spare,bt),'');assert.equal(roadElectricalPart(s,b,'starter')!.id,spare.id);assert.equal(s.roots[oldS.parent].kind,'ground');assert.equal(roadStartupReason(w,a),'');assert.equal(roadStartupReason(w,b),'');assert.deepEqual(s.van,beforeVan);assert.deepEqual(s.equipment,beforeEquip);assert.ok(verify(s))
})
test('Actual road ignition charge/starter wear only on successful driver boarding; independent belt charging/failure, booster and restart',()=>{
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,q=w.players.q
 const battery=roadElectricalPart(s,a,'battery')!,starter=roadElectricalPart(s,a,'starter')!,belt=roadElectricalPart(s,a,'belt')!,other=roadElectricalPart(s,b,'battery')!,otherCharge=other.charge
 battery.charge=3;const old=starter.durability;Object.assign(p,roadDoorPoint(a,0));assert.equal(boardRoad(w,'p',a,0,a.revision),false);assert.equal(battery.charge,3);assert.equal(starter.durability,old)
 Object.assign(p,f.service);const block=grant(w,'p','garage_12');block.charge=2;const service=roadElectricalServiceView(w,'p')!;assert.equal(serviceRoadElectrical(w,'p',block,service.boost),'');assert.equal(block.charge,1);const boosted=battery.charge;assert.ok([27,39].includes(boosted))
 Object.assign(p,roadDoorPoint(a,0));assert.ok(boardRoad(w,'p',a,0,a.revision));assert.equal(battery.charge,boosted-3);assert.equal(starter.durability,old-.4);assert.ok(roadRunning(a));const start=battery.charge;assert.equal(advanceRoadElectrical(w,a),false);assert.ok(battery.charge>start);assert.equal(other.charge,otherCharge)
 belt.durability=1;battery.charge=.2;assert.equal(advanceRoadElectrical(w,a),true);assert.equal(battery.charge,0);assert.ok(a.electricalLocked);assert.equal(roadRunning(a),false);assert.equal(roadElectricalRead(w,b),undefined)
 parkRoad(a);assert.ok(leaveRoad(w,'p'));assert.equal(a.electricalLocked,undefined);Object.assign(q,roadDoorPoint(b,0));assert.ok(boardRoad(w,'q',b,0,b.revision));assert.equal(other.charge,otherCharge-3);parkRoad(b);assert.ok(leaveRoad(w,'q'))
 const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(restored.store!.roadElectrical,s.roadElectrical);assert.equal(restored.store!.items[battery.id].charge,0);assert.equal(restored.store!.items[other.id].charge,otherCharge-3);assert.ok(verify(restored.store!))
})
