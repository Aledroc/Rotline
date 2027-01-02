import test from 'node:test'
import assert from 'node:assert/strict'
import {stretcherFixture} from './stretcher-fixture.ts'
import {available,startAid,incomingAid,healthView} from '../survival/aid.ts'
import {endOfLife,revive,successor,movable,validateLives,disconnect} from '../survival/lifecycle.ts'
import {baseProfile} from '../characters/creation.ts'
import {stretcherPoint,stretcherAidAccess,stretcherCorpseChoice,stretcherReady} from '../survival/stretcher.ts'
import {search} from '../inventory/access.ts'
import {ref} from '../inventory/commands.ts'
import {verify} from '../inventory/ledger.ts'
import {roadStretcher,roadSeatCount,roadCount,roadHullContains,localVehiclePoint,roadSeat} from '../worldgen/road-vehicle-state.ts'
import {roadCargoPoint} from '../inventory/road-cargo.ts'
import {boardRoad,leaveRoad} from '../worldgen/road-control.ts'
import {doorAt} from './road-door-fixture.ts'
import {distance} from './road-density-fixture.ts'
import {tick,type Input,type World} from '../sim.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {commonState,worldFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {inAnyVehicle,initialMobVehicleOccupants} from '../worldgen/van-seats.ts'
import type {Procedure} from '../survival/model.ts'
const idle={x:0,y:0,run:false,slow:false}
const inputs=(ids:readonly string[])=>new Map<string,Input>(ids.map(id=>[id,{...idle}]))
function open(w:World,id:string,cargo:string){assert.equal(search(w,id,{v:1,type:'Search',commandId:'actual-rear',inputSeq:1,from:ref(w.store!.roots[cargo]),option:'0'}),'')}
const choice=(w:World,id:string,who:string,op:Procedure)=>available(w,id,who).find(a=>a.op===op)!
function start(w:World,id:string,who:string,op:Procedure){const a=choice(w,id,who,op);assert.ok(a&&!a.reason,op+' '+a?.reason);assert.ok(startAid(w,id,who,1,a.key));return a}
function run(w:World,map:Map<string,Input>,n:number){for(let i=0;i<n;i++)tick(w,map)}
function walkRear(f:ReturnType<typeof stretcherFixture>,w:World){
 const [_,helper]=f.ids,p=w.players[helper],v=w.roadVehicles!.find(x=>x.id===f.v.id)!,map=inputs(f.ids),target=doorAt(v,-2.78-.64,f.side*.91)
 for(let n=0;n<100&&distance(p,target)>.15;n++){const dx=target.x-p.x,dy=target.y-p.y;map.set(helper,{...idle,x:dx,y:dy,slow:true});tick(w,map)}
 assert.ok(distance(p,target)<.23&&roadCargoPoint(w,helper,v),'actual shared foot movement to parked rear')
}
function mount(f:ReturnType<typeof stretcherFixture>){const {world:w,ids,cargo,v}=f,[p,h]=ids,map=inputs(ids);open(w,h,cargo);start(w,p,p,'stretcher-permission');start(w,h,p,'stretcher-load');run(w,map,40);assert.ok(v.stretcher);return map}

test('Native downed consent, revocation/motion, real private timed load and exact physical transport, no crawl, same durable root and stopped existing aid',()=>{
 const f=stretcherFixture(['p','h','d']),{world:w,scene,v,ids,root,body,cargo,kit,deadline,route}=f,[patient,helper,driver]=ids,s=w.store!,p=w.players[patient],map=inputs(ids),originalItems=[...root.contents],originalCargo=[...s.roots[cargo].contents],units=kit.count
 const before=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(before.roadVehicles!.find(a=>a.id===v.id)!.stretcher,undefined);assert.equal(before.players[patient].vital.down!.root,root.id)
 open(w,helper,cargo);assert.ok(v.cargoOpen&&s.roots[cargo].open);assert.match(choice(w,helper,patient,'stretcher-load').reason!,/разрешить/);assert.ok(!startAid(w,helper,patient,1,choice(w,helper,patient,'stretcher-load').key));assert.equal(v.stretcher,undefined)
 start(w,patient,patient,'stretcher-permission');assert.match(choice(w,patient,patient,'stretcher-permission').title,/Отозвать/);assert.equal(choice(w,helper,patient,'stretcher-load').reason,undefined);const privateFrame=JSON.stringify(commonState(w));assert.ok(!privateFrame.includes('stretcher-permission')&&!privateFrame.includes('stretcher-load')&&!privateFrame.includes('"'+root.id+'"'))
 start(w,helper,patient,'stretcher-load');assert.equal(incomingAid(w,patient).length,1);assert.equal(incomingAid(w,driver).length,0);start(w,patient,patient,'stretcher-permission');assert.equal(w.players[helper].vital.job,undefined);assert.equal(v.stretcher,undefined);assert.equal(kit.count,units)
 start(w,patient,patient,'stretcher-permission');start(w,helper,patient,'stretcher-load');disconnect(w,patient);p.online=false;p.online=true;assert.equal(w.players[helper].vital.job,undefined);assert.match(choice(w,helper,patient,'stretcher-load').reason!,/разрешить/)
 start(w,patient,patient,'stretcher-permission');map.set(patient,{...idle,x:-Math.cos(v.yaw),y:-Math.sin(v.yaw)});const at={...p};run(w,map,4);assert.ok(distance(p,at)>.025);map.set(patient,{...idle,x:Math.cos(v.yaw),y:Math.sin(v.yaw)});run(w,map,4);map.set(patient,idle);assert.ok(distance(p,at)<.015);assert.match(choice(w,helper,patient,'stretcher-load').reason!,/разрешить/)
 start(w,patient,patient,'stretcher-permission');start(w,helper,patient,'stretcher-load');run(w,map,39);assert.equal(v.stretcher,undefined);run(w,map,1);assert.ok(v.stretcher);assert.equal(roadStretcher(w,patient),v);assert.equal(roadSeat(w,patient),undefined);assert.equal(roadCount(v),1);assert.equal(roadSeatCount(v),3);assert.ok(inAnyVehicle(w,patient)&&initialMobVehicleOccupants(w).has(patient));assert.equal(body.stretcher,v.id);assert.equal(body.root,root.id);assert.deepEqual(root.contents,originalItems);assert.deepEqual(s.roots[cargo].contents,originalCargo);assert.equal(p.hp,0);assert.equal(p.vital.down!.until,deadline);assert.ok(root.unavailable&&distance(p,stretcherPoint(v))<.001&&distance(body,root.where!)<.001)
 const pub=commonState(w),vehicle=pub.roadVehicles!.find(x=>x.id===v.id)!;assert.equal(vehicle.stretcherOccupied,true);assert.equal(vehicle.stretcherPatient,patient);assert.ok(!Object.hasOwn(vehicle,'stretcher'));assert.ok(!JSON.stringify(pub).includes('"'+root.id+'"'));assert.ok(!worldFrame(w,driver).includes('"'+root.id+'"'));assert.equal(revive(w,patient),false);assert.equal(choice(w,patient,patient,'self'),undefined)
 const anchored={...p};map.set(patient,{...idle,x:1,y:0});run(w,map,10);assert.equal(distance(p,anchored),0);assert.equal(body.root,root.id);assert.ok(boardRoad(w,driver,v,0,v.revision));assert.equal(v.cargoOpen,undefined);assert.equal(stretcherAidAccess(w,helper,patient),undefined);assert.ok(!healthView(w,helper).people.includes(patient))
 const initial={...v};map.set(driver,{...idle,x:route.x,y:route.y});run(w,map,12);assert.ok(distance(v,initial)>.2);assert.ok(distance(p,stretcherPoint(v))<.001&&distance(root.where!,p)<.001);map.set(patient,idle);map.set(driver,{...idle,resist:true});for(let n=0;n<60&&v.speed!==0;n++)run(w,map,1);assert.equal(v.speed,0);const travel=distance(v,initial);assert.ok(leaveRoad(w,driver));walkRear(f,w);open(w,helper,cargo);assert.ok(stretcherAidAccess(w,helper,patient)?.exit)
 const malformed=structuredClone(w);delete malformed.dead.find(b=>b.root===root.id)!.stretcher;assert.throws(()=>restore(malformed,w.region,scene),/носилок/)
 const wrong=structuredClone(w);wrong.roadVehicles!.find(a=>a.id===v.id)!.stretcher!.life++;assert.throws(()=>restore(wrong,w.region,scene),/носилок/)
 const shifted=structuredClone(w);shifted.store!.roots[root.id].where!.x+=.5;assert.throws(()=>restore(shifted,w.region,scene),/носилок/)
 const save=restore(JSON.parse(JSON.stringify(w)),w.region,scene),loaded=save.roadVehicles!.find(x=>x.id===v.id)!,r=save.store!.roots[root.id],saved=save.players[patient];assert.ok(stretcherReady(save,loaded)&&loaded.stretcher&&saved.vital.down?.until===deadline);assert.deepEqual(r.contents,originalItems);assert.equal(roadStretcher(save,patient),loaded);assert.equal(saved.online,false);assert.ok(verify(save.store!));for(const id of ids)save.players[id].online=true
 const oldTime=saved.vital.down!.until,unload=choice(save,helper,patient,'stretcher-unload');assert.ok(unload&&!unload.reason);start(save,helper,patient,'stretcher-unload');run(save,inputs(ids),40);assert.equal(loaded.stretcher,undefined);assert.ok(saved.hp===0&&saved.vital.down?.until===oldTime&&!roadHullContains(loaded,saved));assert.deepEqual(r.contents,originalItems)
 // Same actual previously mounted world is restored again for the distinct
 // existing stopped stabilization operation, not a free second live rescue.
 const care=restore(JSON.parse(JSON.stringify(w)),w.region,scene),cv=care.roadVehicles!.find(x=>x.id===v.id)!,cp=care.players[patient];for(const id of ids)care.players[id].online=true
 const med=choice(care,helper,patient,'help');assert.match(med.title,/носилок/);start(care,helper,patient,'help');run(care,inputs(ids),Math.ceil(med.ms/50));assert.ok(!cp.vital.down&&cp.hp>0&&cp.hp<=27&&!roadHullContains(cv,cp));assert.equal(cv.stretcher,undefined);assert.equal(care.store!.roots[root.id],undefined);assert.ok(originalItems.every(i=>!!care.store!.items[i]));assert.equal(care.store!.items[kit.id]?.count??0,units-1);assert.ok(verify(care.store!));validateLives(care)
 console.log('ROTLINE_REAL_STRETCHER_FOCUS '+JSON.stringify({vehicle:v.id,sameRoot:root.id,originalItems:originalItems.length,consent:true,revoke:true,crawlRoundTripInvalidates:true,disconnectInvalidates:true,load40Ticks:true,travel,unchangedDeadline:deadline,safeUnload:true,stoppedActualKit:[units,units-1],revivedHP:cp.hp,restart:true,malformedRejected:true,private:true}))
})

test('Actual native natural expiry at original deadline leaves same physical remains until safe rear unloading; new life is never transported',()=>{
 const f=stretcherFixture(['p','h','d']),{world:w,scene,v,ids,deadline,root,body,cargo,route}=f,[p,h,d]=ids;const map=mount(f),originalItems=[...root.contents]
 w.t=deadline-1;endOfLife(w);assert.ok(w.players[p].vital.down&&v.stretcher&&!v.stretcher.dead);w.t=deadline;endOfLife(w);assert.ok(w.players[p].vital.deceased&&v.stretcher?.dead&&body.stretcher===v.id&&root.unavailable&&!movable(body));assert.equal(roadStretcher(w,p),undefined);assert.ok(originalItems.every(i=>root.contents.includes(i)));const record=w.settlement.records.at(-1)!;assert.equal(record.key,body.record);assert.ok(root.contents.includes(record.diary));assert.equal(commonState(w).roadVehicles!.find(x=>x.id===v.id)!.stretcherPatient,undefined);assert.ok(!commonState(w).dead.some(x=>x.root===root.id));validateLives(w)
 const old=restore(JSON.parse(JSON.stringify(w)),w.region,scene),car=old.roadVehicles!.find(x=>x.id===v.id)!;assert.ok(car.stretcher?.dead&&old.store!.roots[root.id].unavailable);assert.ok(verify(old.store!))
 assert.ok(successor(w,p,record.key,baseProfile('medic')));const next={...w.players[p]},before={...v};assert.ok(boardRoad(w,d,v,0,v.revision));map.set(d,{...idle,x:route.x,y:route.y});run(w,map,10);assert.ok(distance(v,before)>.2&&distance(body,stretcherPoint(v))<.001);assert.equal(distance(w.players[p],next),0);assert.equal(roadStretcher(w,p),undefined);map.set(d,{...idle,resist:true});for(let n=0;n<60&&v.speed!==0;n++)run(w,map,1);assert.equal(v.speed,0);assert.ok(leaveRoad(w,d));walkRear(f,w);open(w,h,cargo);assert.ok(stretcherCorpseChoice(w,h,v)?.exit)
 const option=roomOptions(w,h).find(o=>o.op==='stretcher-remains-unload')!;assert.ok(option&&!option.reason);assert.ok(useRoom(w,h,exactIntentOf(option)));w.t=w.players[h].job!.until;workRoom(w,h,false);assert.equal(v.stretcher,undefined);assert.equal(body.stretcher,undefined);assert.ok(!root.unavailable&&movable(body)&&!roadHullContains(v,body));assert.equal(body.root,root.id);assert.ok(root.contents.includes(record.diary));assert.ok(verify(w.store!));validateLives(w)
 console.log('ROTLINE_REAL_STRETCHER_EXPIRY '+JSON.stringify({deadline,record:record.key,sameRoot:root.id,diary:record.diary,naturalDeath:true,newLife:w.players[p].vital.life,bodyOnlyTravel:distance(v,before),safeActualCorpseUnload:true,restart:true}))
})
