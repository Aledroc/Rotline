import test from 'node:test'
import assert from 'node:assert/strict'
import {sedanFourFixture} from './sedan-four-fixture.ts'
import {distance} from './road-density-fixture.ts'
import {ward,scene,idle} from './ward.ts'
import {brakeFixture} from './van-brake-fixture.ts'
import {boardRoad,driveRoad,switchRoadSeat,leaveRoad} from '../worldgen/road-control.ts'
import {roadSeats,roadSeat} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {boardVan,boardPassenger,driveVan} from '../worldgen/van-control.ts'
import {vanSeat,seatRevision} from '../worldgen/van-seats.ts'
import {batteryPart} from '../worldgen/van-electrical.ts'
import {beltPrompt,advanceVehicleBelt} from '../worldgen/vehicle-belts.ts'
import {answerSeatSwap,advanceSeatSwaps,offerSeatSwap,seatSwapFor,seatSwapTicks} from '../worldgen/seat-swap.ts'
import {roomOptions,useRoom,exactIntentOf} from '../interiors/actions.ts'
import {commonState,commonFrame,worldFrame} from '../inventory/public.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {posePrefix,poseSnapshotReader} from '../network/pose-snapshots.ts'
import {columnPrefix,columnSnapshots,columnSnapshotReader} from '../network/column-snapshots.ts'
import {verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {tick,type World} from '../sim.ts'
import {disconnect} from '../survival/lifecycle.ts'

const option=(w:World,id:string,op:string)=>{const o=roomOptions(w,id).find(x=>x.op===op);assert.ok(o,op);return o}
function choose(w:World,id:string,op:string){const o=option(w,id,op);assert.equal(o.reason,undefined,o.reason);assert.ok(useRoom(w,id,exactIntentOf(o)))}
function pending(w:World,id:string){const r=seatSwapFor(w,id);assert.ok(r?.kind==='offer');return r}
test('real sedan physical occupied consent: explicit offer/no debit, decline/cancel/expiry/motion/belt/stale/disconnect, atomic passenger and driver swaps and private full/delta/refresh',()=>{
 const {world:w,v,scene,route}=sedanFourFixture(['p','q','r','s']),s=w.store!,[a,b,c,d]=['p','q','r','s']
 for(const [i,id] of [a,b,c].entries())assert.ok(boardRoad(w,id,v,i,v.revision))
 const battery=roadElectricalPart(s,v,'battery')!,initialSeats=roadSeats(v),initialRev=v.revision,initialCharge=battery.charge,position={...v},initialSound=w.events.length,originalMounted=structuredClone(s.roadElectrical),originalGlass=structuredClone(s.roadWindows)
 const offer=(id:string,target:number)=>choose(w,id,'seat-swap-offer-'+target)
 offer(b,2);const first=pending(w,b);assert.equal(first.serial,pending(w,c).serial);assert.deepEqual(roadSeats(v),initialSeats);assert.equal(v.revision,initialRev);assert.equal(battery.charge,initialCharge);assert.equal(w.events.length,initialSound);assert.equal(seatSwapFor(w,a),undefined)
 assert.equal(answerSeatSwap(w,b,first.serial,'accept'),false);assert.equal(answerSeatSwap(w,a,first.serial,'accept'),false);assert.equal(offerSeatSwap(w,v.id,a,0,b,1,v.revision),false);assert.equal(pending(w,b).serial,first.serial)
 assert.equal(Object.hasOwn(JSON.parse(JSON.stringify(w)),'seatSwap'),false)
 assert.equal(Object.hasOwn(commonState(w),'seatSwap'),false)
 const common=commonFrame(w),full=JSON.parse(worldFrame(w,b,common));assert.deepEqual(full.seatSwap,first);assert.equal(Object.hasOwn(JSON.parse(worldFrame(w,d,common)),'seatSwap'),false)
 const normal=roomSnapshots(),poses=roomSnapshots(),columns=columnSnapshots(),read=[snapshotReader(),poseSnapshotReader(),columnSnapshotReader()],peer=[snapshotReader(),poseSnapshotReader(),columnSnapshotReader()]
 let prev:number|undefined,delta=0
 function frames(expected:boolean,refresh=false){
  const st=commonState(w),plain=commonFrame(w),n=normal.capture(plain,w.t,true)!,pose=posePrefix(st)!,p=poses.capture(pose.common,w.t,true,false,false)!,col=columnPrefix(st)!,k=columns.capture(col,w.t)!
  const prefixes=[refresh?n.full:n.compactFor(prev)??n.full,(refresh?p.full:p.compactFor(prev)??p.full)+pose.suffix,k.prefixFor(refresh?undefined:prev)]
  for(let i=0;i<3;i++){const A=JSON.parse(worldFrame(w,b,prefixes[i])),D=JSON.parse(worldFrame(w,d,prefixes[i]));if(A.snapshotBase!==undefined){delta++;assert.ok(!A.snapshotPatch?.some((op:{path:string})=>op.path.startsWith('/seatSwap')))}assert.equal(!!read[i].read(A)?.seatSwap,expected);assert.equal(Object.hasOwn(peer[i].read(D)!,'seatSwap'),false)}
  prev=w.t
 }
 frames(true);choose(w,c,'seat-swap-decline');assert.deepEqual(roadSeats(v),initialSeats);assert.equal(battery.charge,initialCharge);assert.equal(seatSwapFor(w,b)?.kind,'result')
 w.t+=81;advanceSeatSwaps(w);frames(false);assert.ok(delta>0);w.t++;frames(false,true)
 offer(b,2);const cancel=pending(w,c);choose(w,b,'seat-swap-cancel');assert.equal(answerSeatSwap(w,c,cancel.serial,'accept'),false)
 offer(b,2);const expire=pending(w,c);w.t+=seatSwapTicks;advanceSeatSwaps(w);assert.equal(answerSeatSwap(w,c,expire.serial,'accept'),false)
 offer(b,2);const old=pending(w,c);const stale=exactIntentOf(option(w,c,'seat-swap-accept'));assert.ok(switchRoadSeat(w,c,v,2,3,v.revision));assert.equal(answerSeatSwap(w,c,old.serial,'accept'),false);assert.ok(!useRoom(w,c,stale));assert.deepEqual(roadSeats(v),[a,b,'',c])
 offer(b,3);const belt=pending(w,c);assert.ok(beltPrompt(w,c)!.run());advanceSeatSwaps(w);w.t+=8;assert.ok(advanceVehicleBelt(w,c));assert.equal(answerSeatSwap(w,c,belt.serial,'accept'),false);assert.match(option(w,b,'seat-swap-offer-3').reason!,/Отстегните/);assert.ok(beltPrompt(w,c)!.run());w.t+=8;assert.ok(advanceVehicleBelt(w,c))
 offer(b,3);const moving=pending(w,c),start={...v};for(let i=0;i<8;i++){driveRoad(w,a,v,route,undefined,20);advanceSeatSwaps(w)}assert.ok(distance(v,start)>.3&&Math.abs(v.speed)>.05);assert.equal(answerSeatSwap(w,c,moving.serial,'accept'),false);assert.match(option(w,b,'seat-swap-offer-3').reason!,/остановки/)
 for(let i=0;i<60&&v.speed!==0;i++)driveRoad(w,a,v,{x:0,y:0,resist:true},undefined,20);assert.equal(v.speed,0);assert.equal(answerSeatSwap(w,c,moving.serial,'accept'),false)
 // Passenger swap neither spends charge nor disturbs driver/control.
 const charge=battery.charge,rev=v.revision;offer(b,3);choose(w,c,'seat-swap-accept');assert.deepEqual(roadSeats(v),[a,c,'',b]);assert.equal(v.revision,rev+1);assert.equal(battery.charge,charge)
 // Battery failure after proposal cannot acknowledge or touch seats.
 offer(c,0);const denied=pending(w,a),prior=battery.charge;battery.charge=14;assert.equal(answerSeatSwap(w,a,denied.serial,'accept'),false);assert.equal(battery.charge,14);assert.deepEqual(roadSeats(v),[a,c,'',b]);battery.charge=prior
 const before=roadSeats(v),driverRevision=v.revision;offer(c,0);const accepted=pending(w,a);assert.equal(battery.charge,prior);choose(w,a,'seat-swap-accept');assert.deepEqual(roadSeats(v),[c,a,'',b]);assert.equal(battery.charge,prior-4);assert.equal(v.revision,driverRevision+1);assert.equal(answerSeatSwap(w,a,accepted.serial,'accept'),false)
 const stopped={...v};driveRoad(w,a,v,route,undefined,20);assert.equal(distance(v,stopped),0);for(let i=0;i<8;i++)driveRoad(w,c,v,route,undefined,20);assert.ok(distance(v,stopped)>.3)
 for(let i=0;i<60&&v.speed!==0;i++)driveRoad(w,c,v,{x:0,y:0,resist:true},undefined,20);assert.equal(v.speed,0)
 offer(a,3);const disconnected=pending(w,b);disconnect(w,b);w.players[b].online=false;assert.equal(answerSeatSwap(w,b,disconnected.serial,'accept'),false)
 offer(a,0);const save=JSON.parse(JSON.stringify(w));assert.ok(!Object.hasOwn(save,'seatSwap'));const restored=restore(save,w.region,scene);assert.equal(seatSwapFor(restored,a),undefined);assert.deepEqual(roadSeats(restored.roadVehicles!.find(x=>x.id===v.id)!),['','','','']);assert.deepEqual(restored.store!.roadElectrical,originalMounted);assert.deepEqual(restored.store!.roadWindows,originalGlass);assert.ok(verify(restored.store!))
 console.log('ROTLINE_REAL_SEAT_CONSENT '+JSON.stringify({realVehicle:v.id,offerNoMutation:true,declineCancelExpiry:true,motionBeltStaleDisconnect:true,thirdPrivate:true,deltaFrames:delta,legacyPoseColumns:true,passengerNoDebit:true,driverDebit:[prior,prior-4],before,after:roadSeats(v),actualDrive:distance(v,stopped),restartNoPending:true}))
})
test('actual original van three occupied places use identical private consent and native −4 driver start; prior free-seat path retained',()=>{
 const {w,s,inputs}=ward(4);w.fixed=true;s.items[s.equipment.auto_01].charge=80;const f=brakeFixture(w,scene,'p');s.van.fuel=5000
 Object.assign(w.players.q,f.at(.72,-1.55));Object.assign(w.players.r,f.at(-1.15,1.55));assert.ok(boardVan(w,'p'));assert.ok(boardPassenger(w,'q'));assert.ok(boardPassenger(w,'r'))
 const battery=batteryPart(w)!,charge=battery.charge,rev=seatRevision(w)
 choose(w,'q','seat-swap-offer-2');assert.equal(pending(w,'r').vehicle,'van');assert.equal(seatSwapFor(w,'p'),undefined);choose(w,'r','seat-swap-accept');assert.equal(vanSeat(w,'q'),2);assert.equal(vanSeat(w,'r'),1);assert.equal(seatRevision(w),rev+1);assert.equal(battery.charge,charge)
 choose(w,'p','seat-swap-offer-2');assert.equal(w.driver,'p');assert.equal(battery.charge,charge);choose(w,'q','seat-swap-accept');assert.equal(w.driver,'q');assert.equal(vanSeat(w,'p'),2);assert.equal(vanSeat(w,'r'),1);assert.equal(battery.charge,charge-4);assert.equal(seatRevision(w),rev+2)
 const start={...w.sites[1]};driveVan(w,'p',{x:1,y:1},undefined,12,20);assert.equal(distance(w.sites[1],start),0);for(let i=0;i<12;i++)driveVan(w,'q',{x:1,y:1},undefined,12,20);assert.ok(distance(w.sites[1],start)>.2)
 for(let i=0;i<50&&w.sites[1].speed;i++)driveVan(w,'q',{x:0,y:0,resist:true},undefined,12,20);assert.equal(w.sites[1].speed,0)
 choose(w,'p','seat-swap-offer-1');const r=pending(w,'r');inputs.set('q',{...idle,x:1,y:1});tick(w,inputs);assert.equal(answerSeatSwap(w,'r',r.serial,'accept'),false);assert.ok(verify(s))
 console.log('ROTLINE_REAL_VAN_SEAT_CONSENT '+JSON.stringify({passengerNoDebit:true,driverDebit:[charge,charge-4],sameRealSeats:true,actualDrive:distance(w.sites[1],start),motionCancels:true}))
})
