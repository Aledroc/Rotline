import test from 'node:test'
import assert from 'node:assert/strict'
import {restore} from '../persistence.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {commonFrame} from '../inventory/public.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {roadBrakePart,roadBrakeKey,roadBrakeCondition,roadBrakeFactor,roadBrakeWeak,wearRoadBrakes,initializeRoadBrakes,validRoadBrakes} from '../worldgen/road-brakes.ts'
import {brakePart,brakeFactor,initializeVanBrakes} from '../worldgen/van-brakes.ts'
import {brakeAxles,brakeForce} from '../worldgen/brake-axle.ts'
import {roadWheelServiceView,roadWheelPoint} from '../inventory/road-wheel-service.ts'
import {serviceRoadBrake} from '../inventory/road-brake-service.ts'
import {boardRoad,driveRoad,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {advanceVan,type VanPose} from '../worldgen/van-dynamics.ts'
import {roadWheelFixture} from './road-wheel-fixture.ts'

test('24 independently mounted axle kits, exact old physical front, condition/residual mirrored to missing rear, braking identical on migration and no loose loot',()=>{
 const {world:w,scene,first:f}=roadWheelFixture(['p','q']),s=w.store!,fleet=w.roadVehicles!;assert.equal(fleet.length,11);assert.ok(validRoadBrakes(s))
 const ids=new Set<string>();for(const v of fleet){for(const axle of brakeAxles){const p=roadBrakePart(s,v,axle)!;assert.ok(p&&p.definitionId==='auto_11'&&p.parent===roadBrakeKey(v.id)&&!ids.has(p.id));ids.add(p.id)}assert.equal(roadBrakeFactor(w,v),1)}for(const axle of brakeAxles){const p=brakePart(s,axle)!;assert.ok(p&&!ids.has(p.id));ids.add(p.id)}assert.equal(ids.size,24)
 const legacy=JSON.parse(JSON.stringify(w)) as typeof w,st=legacy.store!;for(const a of legacy.roadVehicles!){const x=st.roadBrakes![a.id],rear=x.rear!.part;delete st.items[rear];st.roots[roadBrakeKey(a.id)].contents.splice(st.roots[roadBrakeKey(a.id)].contents.indexOf(rear),1);delete x.rear}const rear=st.van.rearBrake!.part;delete st.items[rear];st.roots['van/installed'].contents.splice(st.roots['van/installed'].contents.indexOf(rear),1);delete st.van.rearBrake
 const x=st.roadBrakes![f.v.id];st.items[x.part].durability=37;x.wear=.027;x.generation=4;const old=structuredClone(st.items[x.part]),orig=st.items[st.equipment.auto_11];orig.durability=48;st.van.brakeWear=.021;st.van.brakeGeneration=3;const oldVan=structuredClone(orig),count=Object.keys(st.items).length,origCargo=Object.fromEntries(Object.entries(st.roots).filter(([id])=>id.endsWith('/cargo')||id==='van/trunk')),oldShock=structuredClone(st.roadShocks),oldWheel=structuredClone(st.roadWheels)
 const oldRoadForce=roadBrakeFactor(legacy,legacy.roadVehicles!.find(a=>a.id===f.v.id)!),oldVanForce=brakeFactor(legacy);assert.equal(oldRoadForce,brakeForce(37-.027));assert.equal(oldVanForce,brakeForce(48-.021));const saved=restore(legacy,w.region,scene),r=saved.store!,a=saved.roadVehicles!.find(a=>a.id===f.v.id)!
 assert.equal(Object.keys(r.items).length,count+12);assert.deepEqual(roadBrakePart(r,a,'front'),old);assert.equal(roadBrakeCondition(r,a,'rear'),37-.027);assert.equal(r.roadBrakes![a.id].generation,4);/* Original parkVan historically flushes pending wear before inventory restore. */assert.deepEqual(brakePart(r,'front'),{...oldVan,durability:oldVan.durability-.021,rev:oldVan.rev+1});assert.equal(r.van.brakeWear,0);assert.equal(r.van.rearBrake!.wear,0);assert.equal(brakePart(r,'rear')!.durability,48-.021);assert.equal(roadBrakeFactor(saved,a),oldRoadForce);assert.equal(brakeFactor(saved),oldVanForce);assert.deepEqual(r.roadShocks,oldShock);assert.deepEqual(r.roadWheels,oldWheel);for(const [id,b] of Object.entries(origCargo))assert.deepEqual(r.roots[id],b)
 const exact=JSON.stringify(r);initializeRoadBrakes(saved);initializeVanBrakes(saved);assert.equal(JSON.stringify(r),exact);assert.ok(verify(r));const pub=JSON.parse(commonFrame(saved)+'}');assert.ok(!pub.roadBrakes&&!JSON.stringify(pub).includes('"'+old.id+'"'));console.log('24 actual axle kits and exact legacy braking',oldRoadForce,oldVanForce,'12 protected parts added only')
})
test('Actual swept stopping independently affected by front and rear, each dissipated work only, barriers still absolute',()=>{
 const {world:w,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,front=roadBrakePart(s,a,'front')!,rear=roadBrakePart(s,a,'rear')!,other=structuredClone(s.roadBrakes![b.id]);Object.assign(p,f.door);assert.ok(boardRoad(w,'p',a,0,a.revision))
 const start={x:a.x,y:a.y,yaw:a.yaw,track:a.track,level:a.level},sign=Math.sign(Math.cos(a.yaw)*f.input.x+Math.sin(a.yaw)*f.input.y)||1
 function stop(fc:number,rc:number){front.durability=fc;rear.durability=rc;const r=s.roadBrakes![a.id];r.wear=0;r.rear!.wear=0;Object.assign(a,start,{speed:sign*4});let n=0
  while(a.speed&&n++<100)driveRoad(w,'p',a,{x:0,y:0},undefined,20)
  assert.equal(a.speed,0);assert.ok(roadBrakeCondition(s,a,'front')!<fc&&roadBrakeCondition(s,a,'rear')!<rc);return {distance:Math.hypot(a.x-start.x,a.y-start.y),steps:n}
 }
 const weakF=stop(12,100),weakR=stop(100,24),good=stop(96,96),both=stop(12,24);assert.ok(weakF.distance>good.distance*1.25&&weakR.distance>good.distance*1.1&&both.distance>weakF.distance,JSON.stringify({weakF,weakR,good,both}));console.log('ROTLINE_AXLE_STOP '+JSON.stringify({weakF,weakR,good,both}))
 const before=brakeAxles.map(k=>roadBrakeCondition(s,a,k));Object.assign(a,start,{speed:0});for(let i=0;i<8;i++)driveRoad(w,'p',a,f.input,undefined,20);assert.deepEqual(brakeAxles.map(k=>roadBrakeCondition(s,a,k)),before);assert.deepEqual(s.roadBrakes![b.id],other)
 let calls=0;const hit=advanceVan({x:0,y:0,yaw:0,speed:12} as VanPose,{x:0,y:0},(_a,b)=>b.x>.2?undefined:{level:0},12,20,.28,()=>calls++);assert.equal(hit.speed,0);assert.equal(calls,0)
 parkRoad(a);assert.ok(leaveRoad(w,'p'));assert.equal(s.roadBrakes![a.id].wear,0);assert.equal(s.roadBrakes![a.id].rear!.wear,0);assert.ok(verify(s))
})
test('Exact actual wheel-side and axle service, other axle/car and all other IDs stay unchanged; old kit grounded, restart',()=>{
 const {world:w,scene,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,old=roadBrakePart(s,a,'front')!,otherOld=roadBrakePart(s,b,'rear')!,van=structuredClone(s.van),equipment=structuredClone(s.equipment),wheels=structuredClone(s.roadWheels),electrical=structuredClone(s.roadElectrical)
 old.durability=12;otherOld.durability=24;wearRoadBrakes(w,a,10);assert.ok(Math.abs(roadBrakeCondition(s,a,'front')!-11.9752)<1e-6&&Math.abs(roadBrakeCondition(s,a,'rear')!-99.9848)<1e-6);const untouchedA=structuredClone(s.roadBrakes![a.id].rear),untouchedB=structuredClone({part:s.roadBrakes![b.id].part,generation:s.roadBrakes![b.id].generation,wear:s.roadBrakes![b.id].wear});assert.ok(roadBrakeWeak(w,a)&&roadBrakeWeak(w,b))
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(roadBrakePart(saved.store!,saved.roadVehicles!.find(v=>v.id===a.id)!,'front')!.id,old.id);assert.equal(saved.store!.roadBrakes![a.id].rear!.wear,.0152)
 const av=roadWheelServiceView(w,'p')!.brake!,bv=roadWheelServiceView(w,'q')!.brake!,donor=grant(w,'p','auto_11'),second=grant(w,'q','auto_11');donor.durability=94;second.durability=91;assert.equal(av.axle,'front');assert.equal(bv.axle,'rear');assert.equal(rootOf(s,donor).owner,'p')
 assert.match(serviceRoadBrake(w,'p',donor,av.option),/домкрат/);assert.notEqual(serviceRoadBrake(w,'q',second,av.option),'')
 for(const id of ['p','q']){grant(w,id,'garage_01');grant(w,id,'garage_02')}
 Object.assign(p,roadWheelPoint(a,'rl'));assert.notEqual(serviceRoadBrake(w,'p',donor,av.option),'');Object.assign(p,f.wheel)
 assert.ok(!view(w,'p').items.some(v=>v.id===old.id));assert.equal(quickOptions(w,'p',view(w,'p'),false).options.find(r=>r.id==='road-brakes')?.reason,undefined)
 assert.equal(serviceRoadBrake(w,'p',donor,av.option),'');assert.equal(roadBrakePart(s,a,'front')!.id,donor.id);assert.equal(s.roots[old.parent].kind,'ground');assert.ok(old.durability<12);assert.deepEqual(s.roadBrakes![a.id].rear,untouchedA);assert.equal(roadBrakeFactor(w,a),1);assert.notEqual(serviceRoadBrake(w,'p',donor,av.option),'')
 assert.equal(serviceRoadBrake(w,'q',second,bv.option),'');assert.equal(roadBrakePart(s,b,'rear')!.id,second.id);assert.equal(s.roots[otherOld.parent].kind,'ground');assert.equal(roadBrakeFactor(w,b),1);assert.deepEqual({part:s.roadBrakes![b.id].part,generation:s.roadBrakes![b.id].generation,wear:s.roadBrakes![b.id].wear},untouchedB)
 assert.deepEqual(s.van,van);assert.deepEqual(s.equipment,equipment);assert.deepEqual(s.roadWheels,wheels);assert.deepEqual(s.roadElectrical,electrical);assert.ok(verify(s));const again=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(again.store!.roadBrakes,s.roadBrakes);assert.equal(again.store!.items[old.id].parent,old.parent);assert.ok(verify(again.store!))
})
