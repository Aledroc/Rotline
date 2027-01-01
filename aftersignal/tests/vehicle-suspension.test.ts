import test from 'node:test'
import assert from 'node:assert/strict'
import {roadWheelFixture} from './road-wheel-fixture.ts'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {roadShock,vanShock,shockKey,syncShockMin,initializeRoadShocks,initializeVanShocks,roadPayload,vanPayload,payloadFuel,suspensionHandling,roughVehicleSurface,accumulateShockTravel,flushShockWear,impactShocks,validRoadShocks,validVanShocks} from '../worldgen/vehicle-suspension.ts'
import {roadShockServiceView,vanShockServiceView,serviceShock,vanShockPoint,vanShockReach} from '../inventory/shock-service.ts'
import {grant,owned,personal,refresh,ground} from '../inventory/actors.ts'
import {mass,move,issue,verify,rootOf} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {wheelSlots} from '../worldgen/van-wheels.ts'
import {roadDoorPoint,boardRoad,driveRoad,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {clear,type World} from '../sim.ts'
import {burnVanFuel} from '../worldgen/van-resources.ts'
import {boardVan,leaveVan} from '../worldgen/van-control.ts'
import {advanceVan} from '../worldgen/van-dynamics.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {commonFrame} from '../inventory/public.ts'
import {distance} from './road-density-fixture.ts'

function donor(w:World,id:string,condition:number){const s=w.store!;if(!owned(s,id,'garage_01').length)grant(w,id,'garage_01');if(!owned(s,id,'tools_04').length)grant(w,id,'tools_04');const v=issue(s,personal(s,id,'hands'),'auto_12');v.durability=condition;refresh(w,id);return v}
import {loadCargo} from './vehicle-suspension-fixture.ts'
test('48 genuinely installed independent corner shocks; preserve exact old auto12 identity as FL and previous cargo, additive idempotent',()=>{
 const {world:w,scene}=roadWheelFixture(['p','q']),s=w.store!,ids=new Set<string>();assert.equal(w.roadVehicles!.length,11)
 for(const a of w.roadVehicles!)for(const k of wheelSlots){const p=roadShock(s,a,k)!;assert.ok(p&&p.definitionId==='auto_12'&&p.parent===shockKey(a.id)&&p.durability===100&&!ids.has(p.id));ids.add(p.id)}
 for(const k of wheelSlots){const p=vanShock(s,k)!;assert.ok(p&&p.parent==='van/installed'&&p.durability===100&&!ids.has(p.id));ids.add(p.id)}assert.equal(ids.size,48);assert.ok(validVanShocks(s)&&validRoadShocks(s))
 const original=vanShock(s,'fl')!,legacy=JSON.parse(JSON.stringify(w)) as typeof w,st=legacy.store!,old=st.items[original.id];old.durability=47;st.equipment.auto_12=old.id
 const historical=structuredClone(old),cargo=Object.fromEntries(Object.entries(st.roots).filter(([id])=>id.endsWith('/cargo')||id==='van/trunk')),wheel=structuredClone(st.roadWheels)
 for(const a of legacy.roadVehicles!){for(const k of wheelSlots)delete st.items[st.roadShocks![a.id].mounted[k]];delete st.roots[shockKey(a.id)]}delete st.roadShocks
 const root=st.roots['van/installed'];for(const k of wheelSlots.filter(k=>k!=='fl')){const id=st.van.shocks!.mounted[k];delete st.items[id];root.contents.splice(root.contents.indexOf(id),1)}delete st.van.shocks
 const count=Object.keys(st.items).length,r=restore(legacy,w.region,scene),rs=r.store!;assert.equal(Object.keys(rs.items).length,count+47);assert.deepEqual(vanShock(rs,'fl'),historical);assert.equal(rs.van.shocks!.min,47);assert.deepEqual(rs.roadWheels,wheel);for(const [k,v] of Object.entries(cargo))assert.deepEqual(rs.roots[k],v)
 const exact=JSON.stringify(rs);initializeRoadShocks(r);initializeVanShocks(r);assert.equal(JSON.stringify(rs),exact);assert.ok(verify(rs));const publicData=JSON.parse(commonFrame(r)+'}');assert.ok(!publicData.roadShocks&&publicData.vehicleStatus.shockWeak);assert.ok(!JSON.stringify(publicData).includes('"'+original.id+'"'))
})
test('real cargo revision, physical same-model swept acceleration/fuel, healthy exact kernel, rough handling and bounded movement-only clunk',()=>{
 const {world:w,scene,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,a=f.v,other=g.v,root=s.roots[a.id+'/cargo'],floor=ground(s,w.players.p);for(const k of root.contents.slice())assert.equal(move(s,s.items[k],floor).code,'');assert.equal(roadPayload(w,a),0)
 assert.equal(suspensionHandling(0,100,true),undefined);assert.equal(payloadFuel(1),1.25)
 const pose={...a},model=roadPrototype(a.kind);assert.deepEqual(advanceVan(pose,f.input,()=>({level:0}),model.speed,20,1,undefined,model.physics,suspensionHandling(0,100,true)),advanceVan(pose,f.input,()=>({level:0}),model.speed,20,1,undefined,model.physics))
 Object.assign(w.players.p,f.door);assert.ok(boardRoad(w,'p',a,0,a.revision));const start={...a},roll=(load:number)=>{let travel=0;const energy=a.fuelMl-(a.fuelRemainder??0);for(let n=0;n<12;n++){const q={...a};driveRoad(w,'p',a,f.input,undefined,20);travel+=distance(q,a)}const consumption=energy-(a.fuelMl-(a.fuelRemainder??0));assert.ok(travel>.15);assert.ok(Math.abs((consumption-model.idleMl*12/20)/(travel*model.travelMl)-payloadFuel(load))<1e-6);return {speed:Math.abs(a.speed),travel,consumption}}
 const unloaded=roll(0);Object.assign(a,start);const oldOther=structuredClone(s.roadShocks![other.id]),load=loadCargo(w,root.id,'p'),ratio=roadPayload(w,a);assert.equal(ratio,mass(s,root)/root.maxLoadG);assert.ok(ratio>.74&&ratio<=.76)
 const loaded=roll(ratio);assert.ok(loaded.speed<unloaded.speed&&loaded.travel<unloaded.travel);const sample=s.items[load.sample];assert.equal(move(s,sample,load.floor).code,'');assert.ok(roadPayload(w,a)<ratio);assert.equal(move(s,sample,root).code,'');assert.equal(roadPayload(w,a),ratio);assert.deepEqual(s.roadShocks![other.id],oldOther)
 parkRoad(a);assert.ok(leaveRoad(w,'p'));const r=s.roadShocks![a.id],old=roadShock(s,a,'fl')!;old.durability=10;syncShockMin(s,r,shockKey(a.id));const good=suspensionHandling(ratio,100,true)!,smooth=suspensionHandling(ratio,10,false)!,rough=suspensionHandling(ratio,10,true)!;assert.ok(rough.accel<smooth.accel&&rough.steer<smooth.steer&&rough.targetSpeed<smooth.targetSpeed&&rough.brake<good.brake)
 const groundPoint=Array.from({length:64},(_,i)=>({x:start.x+12*Math.cos(i*Math.PI/32),y:start.y+12*Math.sin(i*Math.PI/32),level:0,speed:3})).find(q=>clear(w,q)&&roughVehicleSurface(scene,q));assert.ok(groundPoint,'actual OSM rough substrate');const count=()=>w.events.filter(e=>e.type==='suspension').length;w.events=[];const d0=old.durability;accumulateShockTravel(w,groundPoint,r,shockKey(a.id),0,true,ratio);assert.equal(count(),0);assert.equal(old.durability,d0)
 w.t=100;accumulateShockTravel(w,groundPoint,r,shockKey(a.id),4.1,true,ratio);assert.equal(count(),1);w.t=110;accumulateShockTravel(w,groundPoint,r,shockKey(a.id),4.1,true,ratio);assert.equal(count(),1);w.t=120;accumulateShockTravel(w,groundPoint,r,shockKey(a.id),.2,true,ratio);assert.equal(count(),2);flushShockWear(s,r,shockKey(a.id));assert.ok(old.durability<d0);assert.deepEqual(s.roadShocks![other.id],oldOther);assert.ok(verify(s));console.log('ROTLINE_PAYLOAD '+JSON.stringify({load:ratio,unloaded,loaded,travelFuelFactor:payloadFuel(ratio),roughClunks:count(),weakRough:rough,weakSmooth:smooth}))
})
test('exact reachable corner physical donor with jack/wrench, stale/other car denied, original real axle and fuel, saved IDs unchanged',()=>{
 const {world:w,scene,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,a=f.v,b=g.v,old=roadShock(s,a,'fl')!,priorB=roadShock(s,b,'rl')!;old.durability=8;priorB.durability=19;syncShockMin(s,s.roadShocks![a.id],shockKey(a.id));syncShockMin(s,s.roadShocks![b.id],shockKey(b.id))
 const ds=[donor(w,'p',94),donor(w,'q',91)],av=roadShockServiceView(w,'p')!,bv=roadShockServiceView(w,'q')!;assert.equal(av.slot,'fl');assert.equal(bv.slot,'rl');assert.ok(quickOptions(w,'p',view(w,'p'),false).options.find(r=>r.id==='road-shock')?.action);assert.notEqual(serviceShock(w,'q',ds[1],av.option),'');Object.assign(w.players.p,roadDoorPoint(a,1));assert.notEqual(serviceShock(w,'p',ds[0],av.option),'');Object.assign(w.players.p,f.wheel)
 const ma=structuredClone(s.roadShocks![a.id].mounted),mb=structuredClone(s.roadShocks![b.id].mounted);assert.equal(serviceShock(w,'p',ds[0],av.option),'');assert.equal(serviceShock(w,'p',ds[0],av.option),'STALE_CONTAINER');assert.equal(serviceShock(w,'q',ds[1],bv.option),'');assert.equal(rootOf(s,old).kind,'ground');assert.equal(rootOf(s,priorB).kind,'ground');assert.equal(roadShock(s,a,'fl')!.id,ds[0].id);assert.equal(roadShock(s,b,'rl')!.id,ds[1].id);for(const k of wheelSlots){if(k!=='fl')assert.equal(s.roadShocks![a.id].mounted[k],ma[k]);if(k!=='rl')assert.equal(s.roadShocks![b.id].mounted[k],mb[k])}
 const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(r.store!.roadShocks,s.roadShocks);assert.ok(verify(r.store!))
 const {world:v,scene:vs,handle}=vanHeadlightFixture(['x','y']),st=v.store!,hero=v.players.x,key='van/installed',part=vanShock(st,'fl')!;part.durability=25;syncShockMin(st,st.van.shocks!,key);const point=vanShockPoint(v,'fl');assert.ok(clear(v,point));Object.assign(hero,point);assert.equal(vanShockReach(v,'x'),'fl');const spare=donor(v,'x',93),ticket=vanShockServiceView(v,'x')!;assert.equal(serviceShock(v,'x',spare,ticket.option),'');assert.equal(rootOf(st,part).kind,'ground');assert.equal(vanShock(st,'fl')!.id,spare.id)
 const cargo=loadCargo(v,'van/trunk','x'),load=vanPayload(v);assert.ok(load>.74&&load<=.76);Object.assign(hero,handle);assert.ok(boardVan(v,'x'));const before=st.van.fuel-(st.van.fuelRemainder??0);assert.ok(burnVanFuel(v,10,20));const used=before-(st.van.fuel-(st.van.fuelRemainder??0));assert.ok(Math.abs(used-(.01+9*payloadFuel(load)))<1e-6);assert.ok(leaveVan(v,'x'));assert.ok(verify(st));const saved=restore(JSON.parse(JSON.stringify(v)),v.region,vs);assert.deepEqual(saved.store!.van.shocks,st.van.shocks);assert.equal(vanPayload(saved),load);assert.ok(verify(saved.store!));const rr=vanShock(st,'rr')!,d=rr.durability;impactShocks(v,st.van.shocks,key,8,true,false);assert.equal(rr.durability,d);assert.ok(vanShock(st,'fl')!.durability<93);console.log('Physical three corners 8→94,19→91,25→93; other mounts unchanged; original loaded travel fuel factor '+payloadFuel(load))
})
