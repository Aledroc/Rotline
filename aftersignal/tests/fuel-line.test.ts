import test from 'node:test'
import assert from 'node:assert/strict'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
import {roadCrashFixture} from './road-body-fixture.ts'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {fuelLineCondition,fuelLineLeakRate,advanceRoadFuelLeak,advanceVanFuelLeak} from '../worldgen/fuel-line.ts'
import {roadFuelLineServiceView,serviceFuelLine,vanFuelLineToken} from '../inventory/fuel-line-service.ts'
import {impactRoadBody} from '../worldgen/road-body.ts'
import {impactVanFront} from '../worldgen/van-body.ts'
import {boardRoad,driveRoad,leaveRoad} from '../worldgen/road-control.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {vanHoodGeneration,setVanHood} from '../inventory/van-hood.ts'
import {vanAirPart} from '../worldgen/engine-air.ts'
import {duration} from '../characters/work.ts'
import {grant,owned,refresh} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {commonFrame} from '../inventory/public.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {vehicleWorkshopView} from '../inventory/van-workshop-view.ts'
import {inspectVanStartingGear} from '../inventory/van-workshop.ts'
import {tick} from '../sim.ts'
function material(w:ReturnType<typeof roadElectricalFixture>['world'],id:string){
 const s=w.store!,tube=grant(w,id,'salvage_13'),fix=grant(w,id,'salvage_12'),key=owned(s,id,'tools_04').find(x=>x.durability>0)??grant(w,id,'tools_04');refresh(w,id);return {tube,fix,key}
}
test('Real OSM swept severe nose contact damages only its fuel circuit; side/reverse/mild and held repeated contact leave exact previous line, legacy unchanged',()=>{
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v
 assert.ok(w.roadVehicles!.every(v=>v.fuelLine===undefined));const old=JSON.parse(JSON.stringify(w)),rs=restore(old,w.region,scene);assert.deepEqual(rs.roadVehicles,w.roadVehicles);assert.equal(rs.store!.van.fuelLine,undefined);assert.equal(duration({},vanAirPart(s,'fan')!),12000)
 const route=roadCrashFixture(w,scene,'p',a);assert.ok(boardRoad(w,'p',a,0,a.revision));let moving=false
 for(let n=0;n<150;n++){driveRoad(w,'p',a,route.key,undefined,20);if(moving&&a.speed===0)break;if(a.speed>3)moving=true}
 assert.ok(moving&&a.condition<75&&a.speed===0);assert.ok(fuelLineLeakRate(a.fuelLine)>0);assert.equal(a.fuelLine,100-Math.round((100-a.condition)*1.15));const measured=a.fuelLine
 for(let n=0;n<35;n++)driveRoad(w,'p',a,route.key,undefined,20)
 assert.equal(a.fuelLine,measured);impactRoadBody(w,b,8,false);assert.equal(b.fuelLine,undefined);impactRoadBody(w,b,-8,true);assert.equal(b.fuelLine,undefined);impactRoadBody(w,b,6,true);assert.equal(b.fuelLine,undefined);assert.equal(s.van.fuelLine,undefined)
 const invalid=JSON.parse(JSON.stringify(w));invalid.roadVehicles[0].fuelLine=-1;assert.throws(()=>restore(invalid,w.region,scene),/топливная линия/i);console.log('Real solid OSM hit: body',a.condition,'fuel line',measured,'leak',fuelLineLeakRate(measured),'ml/s; actual fan base12s.')
})
test('Real parked finite per-ID leakage through simulation ticks, no public exact condition, exact cold physical service consumes existing tube + fastener, no free fuel or duplicate, restart',()=>{
 const {world:w,scene,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v
 a.fuelLine=20;b.fuelLine=35;a.fuelMl=6000;b.fuelMl=8000
 const unchanged=w.roadVehicles!.filter(v=>v!==a&&v!==b).map(v=>[v.id,v.fuelMl] as const),other=structuredClone(s.van)
 for(let i=0;i<100;i++)tick(w,new Map());assert.equal(a.fuelMl,5960);assert.equal(b.fuelMl,7970);assert.equal(a.driver,'');assert.equal(b.driver,'');assert.equal(a.speed,0);assert.equal(b.speed,0)
 const mid=restore(JSON.parse(JSON.stringify(w)),w.region,scene),ma=mid.roadVehicles!.find(v=>v.id===a.id)!,mb=mid.roadVehicles!.find(v=>v.id===b.id)!;assert.deepEqual([ma.fuelLine,ma.fuelMl,mb.fuelLine,mb.fuelMl],[20,5960,35,7970]);for(let i=0;i<20;i++)tick(mid,new Map());assert.deepEqual([ma.fuelMl,mb.fuelMl],[5952,7964]);
 const pub=JSON.parse(commonFrame(w)+'}');assert.ok(pub.roadVehicles.find((v:{id:string})=>v.id===a.id).fuelLeak);assert.ok(pub.roadVehicles.every((v:{fuelLine?:number})=>v.fuelLine===undefined));assert.equal(roadFuelLineServiceView(w,'p',a),undefined)
 const one=material(w,'p'),two=material(w,'q');assert.ok(setRoadServicePanel(w,'p',a,a.revision,true));assert.ok(setRoadServicePanel(w,'q',b,b.revision,true));const av=roadFuelLineServiceView(w,'p',a)!,bv=roadFuelLineServiceView(w,'q',b)!
 assert.ok(!quickOptions(w,'p',view(w,'p'),false,{vehicle:a.id,section:'oil'}).options.find(x=>x.id==='road-fuel-line')?.reason);assert.notEqual(serviceFuelLine(w,'q',two.tube,av.option),'');assert.notEqual(serviceFuelLine(w,'p',one.tube,bv.option),'')
 s.roadCooling![a.id].temp=101;assert.match(serviceFuelLine(w,'p',one.tube,av.option),/горячий/);s.roadCooling![a.id].temp=20;assert.ok(s.items[one.tube.id]&&s.items[one.fix.id]);const before=a.fuelMl;assert.equal(serviceFuelLine(w,'p',one.tube,av.option),'');assert.equal(a.fuelLine,95);assert.equal(a.fuelMl,before);assert.equal(s.items[one.tube.id],undefined);assert.equal(s.items[one.fix.id],undefined);assert.ok(one.key.durability<100)
 const replay=material(w,'p');assert.equal(serviceFuelLine(w,'p',replay.tube,av.option),'STALE_CONTAINER');assert.ok(s.items[replay.tube.id]&&s.items[replay.fix.id]);for(let i=0;i<100;i++)tick(w,new Map());assert.equal(a.fuelMl,before);assert.equal(b.fuelMl,7940)
 assert.equal(serviceFuelLine(w,'q',two.tube,roadFuelLineServiceView(w,'q',b)!.option),'');assert.equal(b.fuelLine,95);assert.equal(b.fuelMl,7940);for(const [id,fuel] of unchanged)assert.equal(w.roadVehicles!.find(v=>v.id===id)!.fuelMl,fuel);assert.deepEqual(s.van,other)
 const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(r.roadVehicles!.map(v=>[v.id,v.fuelLine,v.fuelMl]),w.roadVehicles!.map(v=>[v.id,v.fuelLine,v.fuelMl]));assert.ok(verify(r.store!));const empty=r.roadVehicles![0];empty.fuelLine=0;empty.fuelMl=3;empty.fuelRemainder=.9;assert.equal(advanceRoadFuelLeak(empty),true);assert.equal(empty.fuelMl,0);assert.equal(empty.fuelRemainder,0);assert.equal(advanceRoadFuelLeak(empty),false);console.log('Real parked 5s leak 6000→5960 / 8000→7970; repaired sedan stable and unrepaired truck continues 7970→7940; no refill or duplicate.')
})
test('Original van real structural line exact private observation, finite repair and stopped consumption after restore; legacy line optional',()=>{
 const {world:w,scene,left}=vanHeadlightFixture(['p','q']),s=w.store!,p=w.players.p
 assert.equal(fuelLineCondition(s.van.fuelLine),100);impactVanFront(w,8,true);assert.equal(s.van.fuelLine,undefined,'no physical driver, no false impact')
 s.van.fuelLine=15;s.van.fuel=7000;const actualRate=fuelLineLeakRate(s.van.fuelLine);assert.equal(actualRate,8);for(let i=0;i<100;i++)tick(w,new Map());assert.equal(s.van.fuel,6960);assert.equal(w.driver,'')
 Object.assign(p,left);assert.ok(setVanHood(w,'p',true,vanHoodGeneration(w)));const m=material(w,'p');inspectVanStartingGear(w,'p',false);assert.match(p.notice!.text,/Течь топлива сохраняется на стоянке/);const row=vehicleWorkshopView(w,'p')!.rows.find(r=>r.key==='fuel-line')!;assert.equal(row.value,15);assert.equal(row.option,vanFuelLineToken(w))
 s.van.engineTemp=99;assert.match(serviceFuelLine(w,'p',m.tube,row.option),/горячий/);s.van.engineTemp=20;const oil=s.van.oil,coolant=s.van.coolant,body=s.van.frontBody;assert.equal(serviceFuelLine(w,'p',m.tube,row.option),'');assert.equal(s.van.fuelLine,95);assert.equal(s.van.fuel,6960);assert.equal(s.van.oil,oil);assert.equal(s.van.coolant,coolant);assert.equal(s.van.frontBody,body);assert.equal(s.items[m.tube.id],undefined);assert.equal(s.items[m.fix.id],undefined)
 const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(r.store!.van.fuelLine,95);assert.equal(r.store!.van.fuel,6960);for(let i=0;i<5;i++)assert.equal(advanceVanFuelLeak(r),false);assert.equal(r.store!.van.fuel,6960);assert.ok(verify(r.store!))
})
