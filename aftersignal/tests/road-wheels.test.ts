import test from 'node:test'
import assert from 'node:assert/strict'
import {restore} from '../persistence.ts'
import {grant} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {view} from '../inventory/access.ts'
import {commonFrame} from '../inventory/public.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {roadWheelKey,roadWheelPart,roadWheelDef,roadWheelFactor,roadWheelLooks,initializeRoadWheels,validRoadWheels,syncRoadWheelCondition,accumulateRoadWheelWear,flushRoadWheelWear} from '../worldgen/road-wheels.ts'
import {wheelSlots} from '../worldgen/van-wheels.ts'
import {roadWheelSize,roadWheelAxles} from '../worldgen/road-prototypes.ts'
import {roadWheelPoint,roadWheelReach,roadWheelServiceView,serviceRoadWheel} from '../inventory/road-wheel-service.ts'
import {roadDoorPoint,boardRoad,parkRoad,leaveRoad,driveRoad} from '../worldgen/road-control.ts'
import {roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {roadWheelFixture} from './road-wheel-fixture.ts'
const tools=(w:ReturnType<typeof roadWheelFixture>['world'],id:string)=>{grant(w,id,'garage_01');grant(w,id,'garage_02')}
test('44 actual independent mounted road tyres across 11 models, exact additive healthy migration, protected roots and no reroll',()=>{
 const {world:w,scene}=roadWheelFixture(['p','q']),s=w.store!,fleet=w.roadVehicles!;assert.equal(fleet.length,11);assert.ok(validRoadWheels(s))
 const ids=new Set<string>();for(const v of fleet){for(const k of wheelSlots){const p=roadWheelPart(s,v,k)!;assert.ok(p&&p.parent===roadWheelKey(v.id)&&p.definitionId===roadWheelDef(v.kind)&&!ids.has(p.id));ids.add(p.id)}assert.equal(roadWheelFactor(w,v),1);assert.equal(roadWheelLooks(w,v),undefined)}assert.equal(ids.size,44)
 const legacy=JSON.parse(JSON.stringify(w)) as typeof w,st=legacy.store!;for(const id of ids)delete st.items[id];for(const v of fleet)delete st.roots[roadWheelKey(v.id)];delete st.roadWheels;for(const id of Object.keys(st.roadHardware??{})){const root=st.roots[id+'/hardware-installed'];for(const part of root.contents)delete st.items[part];delete st.roots[root.id]}delete st.roadHardware
 const oldVan=structuredClone(st.van),oldEquip=structuredClone(st.equipment),oldElectrical=structuredClone(st.roadElectrical),oldCargo=Object.fromEntries(Object.entries(st.roots).filter(([id])=>id.endsWith('/cargo'))),oldCars=structuredClone(legacy.roadVehicles)
 const saved=restore(legacy,w.region,scene),r=saved.store!;assert.deepEqual(saved.roadVehicles,oldCars);assert.deepEqual(r.van,oldVan);assert.deepEqual(r.equipment,oldEquip);assert.deepEqual(r.roadElectrical,oldElectrical);for(const [id,b] of Object.entries(oldCargo))assert.deepEqual(r.roots[id],b)
 const mount=structuredClone(r.roadWheels),count=Object.keys(r.items).length;initializeRoadWheels(saved);assert.deepEqual(r.roadWheels,mount);assert.equal(Object.keys(r.items).length,count);assert.ok(verify(r))
 const f=JSON.parse(commonFrame(saved)+'}');assert.ok(!f.roadWheels&&f.roadVehicles.every((v:{wheelLooks?:unknown})=>!v.wheelLooks));for(const r of Object.values(mount!))for(const id of Object.values(r.mounted))assert.ok(!JSON.stringify(f).includes('"'+id+'"'))
})
test('Actual native axle-specific V, flat incompatible kit denied, real donor swap and separate rear repair, stale/other side/closed panel guards',()=>{
 const {world:w,scene,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,q=w.players.q
 const old=roadWheelPart(s,a,'fl')!,rear=roadWheelPart(s,b,'rl')!;old.durability=0;rear.durability=17;syncRoadWheelCondition(s,a);syncRoadWheelCondition(s,b)
 assert.deepEqual(roadWheelLooks(w,a),[2,0,0,0]);assert.deepEqual(roadWheelLooks(w,b),[0,0,1,0]);assert.equal(roadWheelFactor(w,a),.22);assert.equal(roadWheelFactor(w,b),17/35)
 const prevA=structuredClone(s.roadWheels![a.id]),prevB=structuredClone(s.roadWheels![b.id]),oldVan=structuredClone(s.van),oldElectrical=structuredClone(s.roadElectrical)
 tools(w,'p');tools(w,'q');const donor=grant(w,'p',roadWheelDef(a.kind));donor.durability=94;const patch=grant(w,'q','garage_06')
 const av=roadWheelServiceView(w,'p')!,bv=roadWheelServiceView(w,'q')!;assert.equal(av.slot,'fl');assert.equal(bv.slot,'rl');assert.equal(av.size,'M');assert.equal(bv.size,'L');assert.equal(av.repairable,false);assert.equal(bv.repairable,true);assert.ok(!view(w,'p').items.some(v=>v.id===old.id));assert.equal(quickOptions(w,'p',view(w,'p'),false).options.find(r=>r.id==='road-wheel-replace')?.reason,undefined)
 assert.notEqual(serviceRoadWheel(w,'q',patch,av.option),'');assert.equal(roadWheelReach(w,'p',a),'fl');Object.assign(p,roadDoorPoint(a,1));assert.notEqual(serviceRoadWheel(w,'p',donor,av.option),'');Object.assign(p,f.wheel)
 assert.equal(serviceRoadWheel(w,'p',donor,av.option),'');assert.equal(roadWheelPart(s,a,'fl')!.id,donor.id);assert.equal(s.roots[old.parent].kind,'ground');assert.equal(roadWheelFactor(w,a),1);assert.equal(roadWheelLooks(w,a),undefined);assert.notEqual(serviceRoadWheel(w,'p',donor,av.option),'')
 assert.equal(serviceRoadWheel(w,'q',patch,bv.option),'');assert.equal(roadWheelPart(s,b,'rl')!.id,rear.id);assert.equal(rear.durability,37);assert.equal(roadWheelFactor(w,b),1);assert.equal(roadWheelLooks(w,b),undefined);assert.ok(!s.items[patch.id]);for(const k of wheelSlots){if(k!=='fl')assert.equal(s.roadWheels![a.id].mounted[k],prevA.mounted[k]);if(k!=='rl')assert.equal(s.roadWheels![b.id].mounted[k],prevB.mounted[k])}
 assert.deepEqual(s.van,oldVan);assert.deepEqual(s.roadElectrical,oldElectrical);assert.ok(verify(s))
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(saved.store!.roadWheels,s.roadWheels);assert.ok(verify(saved.store!))
})
test('Actual swept road motion honors weakest tyre cap; stationary/no other wear, front/rear movement wear and cache agreement',()=>{
 const {world:w,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,a=f.v,b=g.v,p=w.players.p,tyre=roadWheelPart(s,a,'fl')!,rear=roadWheelPart(s,a,'rl')!;tyre.durability=0;syncRoadWheelCondition(s,a)
 Object.assign(p,f.door);assert.ok(boardRoad(w,'p',a,0,a.revision));const initial={x:a.x,y:a.y},other=structuredClone(s.roadWheels![b.id]);const cap=roadPrototype(a.kind).speed*Math.max(.28,a.condition/100)*.22
 for(let n=0;n<24;n++){driveRoad(w,'p',a,f.input,undefined,20);assert.ok(Math.abs(a.speed)<=cap+1e-8)}
 assert.ok(Math.hypot(a.x-initial.x,a.y-initial.y)>.15&&s.roadWheels![a.id].wear>0);parkRoad(a);assert.ok(leaveRoad(w,'p'));assert.ok(rear.durability<100);assert.equal(tyre.durability,0);assert.deepEqual(s.roadWheels![b.id],other);assert.equal(s.roadWheels![a.id].wear,0)
 tyre.durability=100;syncRoadWheelCondition(s,a);assert.equal(roadWheelFactor(w,a),1);const fr=roadWheelPart(s,a,'fr')!,rr=roadWheelPart(s,a,'rr')!,d0=fr.durability,d1=rr.durability
 accumulateRoadWheelWear(w,a,0);assert.equal(s.roadWheels![a.id].wear,0);accumulateRoadWheelWear(w,a,80);assert.equal(fr.durability,d0);accumulateRoadWheelWear(w,a,60);assert.ok(d0-fr.durability>d1-rr.durability);assert.equal(s.roadWheels![a.id].wear,0);assert.ok(validRoadWheels(s)&&verify(s))
})
