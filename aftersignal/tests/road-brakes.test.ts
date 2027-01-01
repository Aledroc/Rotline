import test from 'node:test'
import assert from 'node:assert/strict'
import {restore} from '../persistence.ts'
import {grant} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {commonFrame} from '../inventory/public.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {roadBrakePart,roadBrakeKey,roadBrakeCondition,roadBrakeFactor,roadBrakeWeak,wearRoadBrakes,flushRoadBrakeWear,initializeRoadBrakes,validRoadBrakes} from '../worldgen/road-brakes.ts'
import {roadWheelServiceView,roadWheelPoint} from '../inventory/road-wheel-service.ts'
import {serviceRoadBrake} from '../inventory/road-brake-service.ts'
import {roadDoorPoint,boardRoad,driveRoad,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {advanceVan,type VanPose} from '../worldgen/van-dynamics.ts'
import {roadWheelFixture} from './road-wheel-fixture.ts'
test('Actual current fleet 11 independent mounted brake kits; legacy healthy additive without reroll or original van changes',()=>{
 const {world:w,scene}=roadWheelFixture(['p','q']),s=w.store!,fleet=w.roadVehicles!;assert.equal(fleet.length,11);assert.ok(validRoadBrakes(s))
 const ids=new Set<string>();for(const v of fleet){const p=roadBrakePart(s,v)!;assert.ok(p&&p.definitionId==='auto_11'&&p.parent===roadBrakeKey(v.id)&&!ids.has(p.id));ids.add(p.id);assert.equal(roadBrakeCondition(s,v),100);assert.equal(roadBrakeFactor(w,v),1);assert.equal(roadBrakeWeak(w,v),undefined)}assert.equal(ids.size,11)
 const legacy=JSON.parse(JSON.stringify(w)) as typeof w,st=legacy.store!;for(const id of ids)delete st.items[id];for(const v of fleet)delete st.roots[roadBrakeKey(v.id)];delete st.roadBrakes
 const origVan=structuredClone(st.van),origEq=structuredClone(st.equipment),origElectrical=structuredClone(st.roadElectrical),origWheels=structuredClone(st.roadWheels),origCars=structuredClone(legacy.roadVehicles),origCargo=Object.fromEntries(Object.entries(st.roots).filter(([id])=>id.endsWith('/cargo')))
 const saved=restore(legacy,w.region,scene),r=saved.store!;assert.deepEqual(saved.roadVehicles,origCars);assert.deepEqual(r.van,origVan);assert.deepEqual(r.equipment,origEq);assert.deepEqual(r.roadElectrical,origElectrical);assert.deepEqual(r.roadWheels,origWheels);for(const [id,b] of Object.entries(origCargo))assert.deepEqual(r.roots[id],b)
 const mounted=structuredClone(r.roadBrakes),n=Object.keys(r.items).length;initializeRoadBrakes(saved);assert.deepEqual(r.roadBrakes,mounted);assert.equal(Object.keys(r.items).length,n);assert.ok(verify(r))
 const pub=JSON.parse(commonFrame(saved)+'}');assert.ok(!pub.roadBrakes&&pub.roadVehicles.every((v:{brakeWeak?:unknown})=>!v.brakeWeak));for(const p of Object.values(mounted!))assert.ok(!JSON.stringify(pub).includes('"'+p.part+'"'))
})
test('Actual per-road swept braking distance uses installed brake condition, work only on actual dissipated speed, hard obstacle stop independent',()=>{
 const {world:w,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,kit=roadBrakePart(s,a)!,other=structuredClone(s.roadBrakes![b.id]);Object.assign(p,f.door);assert.ok(boardRoad(w,'p',a,0,a.revision))
 const start={x:a.x,y:a.y,yaw:a.yaw,track:a.track,level:a.level},sign=Math.sign(Math.cos(a.yaw)*f.input.x+Math.sin(a.yaw)*f.input.y)||1
 function stop(condition:number){kit.durability=condition;s.roadBrakes![a.id].wear=0;Object.assign(a,start,{speed:sign*4});let n=0
  while(a.speed&&n++<100)driveRoad(w,'p',a,{x:0,y:0},undefined,20)
  assert.equal(a.speed,0);assert.ok(roadBrakeCondition(s,a)!<condition);return {distance:Math.hypot(a.x-start.x,a.y-start.y),steps:n}
 }
 const weak=stop(12),good=stop(96);assert.ok(weak.distance>good.distance*1.8&&weak.steps>good.steps*1.7,JSON.stringify({weak,good}));console.log('actual road swept stop metres',weak.distance.toFixed(3),'→',good.distance.toFixed(3),'steps',weak.steps,'→',good.steps)
 const before=roadBrakeCondition(s,a);Object.assign(a,start,{speed:0});for(let i=0;i<8;i++)driveRoad(w,'p',a,f.input,undefined,20);assert.equal(roadBrakeCondition(s,a),before);assert.deepEqual(s.roadBrakes![b.id],other)
 let calls=0;const hit=advanceVan({x:0,y:0,yaw:0,speed:12} as VanPose,{x:0,y:0},(_a,b)=>b.x>.2?undefined:{level:0},12,20,.28,()=>calls++);assert.equal(hit.speed,0);assert.equal(calls,0)
 parkRoad(a);assert.ok(leaveRoad(w,'p'));assert.equal(s.roadBrakes![a.id].wear,0);assert.ok(verify(s))
})
test('Exact actual wheel-side V service and old kit drop, stale/other car/no tools denied; worn residual and installed IDs survive restart',()=>{
 const {world:w,scene,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,old=roadBrakePart(s,a)!,otherOld=roadBrakePart(s,b)!,van=structuredClone(s.van),equipment=structuredClone(s.equipment),wheels=structuredClone(s.roadWheels),electrical=structuredClone(s.roadElectrical)
 old.durability=12;otherOld.durability=24;wearRoadBrakes(w,a,10);assert.ok(s.roadBrakes![a.id].wear>0);assert.ok(Math.abs(roadBrakeCondition(s,a)!-11.96)<.001);assert.ok(roadBrakeWeak(w,a)&&roadBrakeWeak(w,b))
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(saved.store!.roadBrakes![a.id].part,old.id);assert.ok(Math.abs(roadBrakeCondition(saved.store!,saved.roadVehicles!.find(v=>v.id===a.id)!)!-11.96)<.001)
 const av=roadWheelServiceView(w,'p')!.brake!,bv=roadWheelServiceView(w,'q')!.brake!,donor=grant(w,'p','auto_11'),second=grant(w,'q','auto_11');donor.durability=94;second.durability=91;assert.equal(rootOf(s,donor).owner,'p')
 assert.match(serviceRoadBrake(w,'p',donor,av.option),/домкрат/);assert.notEqual(serviceRoadBrake(w,'q',second,av.option),'')
 for(const id of ['p','q']){grant(w,id,'garage_01');grant(w,id,'garage_02')}
 Object.assign(p,roadWheelPoint(a,'fr'));assert.notEqual(serviceRoadBrake(w,'p',donor,av.option),'');Object.assign(p,f.wheel)
 assert.ok(!view(w,'p').items.some(v=>v.id===old.id));assert.equal(quickOptions(w,'p',view(w,'p'),false).options.find(r=>r.id==='road-brakes')?.reason,undefined)
 assert.equal(serviceRoadBrake(w,'p',donor,av.option),'');assert.equal(roadBrakePart(s,a)!.id,donor.id);assert.equal(s.roots[old.parent].kind,'ground');assert.ok(old.durability<12);assert.equal(roadBrakeFactor(w,a),1);assert.equal(roadBrakeWeak(w,a),undefined);assert.equal(roadBrakePart(s,b)!.id,otherOld.id);assert.notEqual(serviceRoadBrake(w,'p',donor,av.option),'')
 assert.equal(serviceRoadBrake(w,'q',second,bv.option),'');assert.equal(roadBrakePart(s,b)!.id,second.id);assert.equal(s.roots[otherOld.parent].kind,'ground');assert.equal(roadBrakeFactor(w,b),1)
 assert.deepEqual(s.van,van);assert.deepEqual(s.equipment,equipment);assert.deepEqual(s.roadWheels,wheels);assert.deepEqual(s.roadElectrical,electrical);assert.ok(verify(s))
 const again=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(again.store!.roadBrakes,s.roadBrakes);assert.equal(again.store!.items[old.id].parent,old.parent);assert.ok(verify(again.store!))
})
