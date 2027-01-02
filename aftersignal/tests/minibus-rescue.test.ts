import test from 'node:test'
import assert from 'node:assert/strict'
import {minibusRescueFixture} from './minibus-rescue-fixture.ts'
import {rescueAt,rescueTransportOffer,rescueSpeed,useRescueTransport} from '../community/fourth-bed.ts'
import {roomOptions,useRoom,exactIntentOf} from '../interiors/actions.ts'
import {distance} from '../worldgen/spatial.ts'
import {roadDoorCandidates,roadDoorPoint,boardRoad,roadDoorSeat,leaveRoad,switchRoadSeat,rescueRearExitPoint} from '../worldgen/road-control.ts'
import {roadSeat,roadSeatTaken,roadSeatOccupant,roadSeats,roadCount,roadHullContains,localVehiclePoint,roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {worldFrame,commonState} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {tick,type World,type Input} from '../sim.ts'
import {verify} from '../inventory/ledger.ts'
import {roadCargoKey,roadCargoRear,roadCargoPoint} from '../inventory/road-cargo.ts'
import {search} from '../inventory/access.ts'
import {ref} from '../inventory/commands.ts'
import {traversable,type Position} from '../worldgen/scene.ts'
const idle:Input={x:0,y:0,run:false,slow:false}
const act=(w:World,id:string,op:string)=>{const a=roomOptions(w,id).find(x=>x.op===op);assert.ok(a&&!a.reason,op+': '+a?.reason);assert.ok(useRoom(w,id,exactIntentOf(a)));return a}
test('Real existing survivor follows a real ground route to actual minibus rear, occupies one real slot without player identity, physical drive/restart and orderly exit',()=>{
 const f=minibusRescueFixture(['owner','driver']),{w,scene,v,npc,owner,driver,origin,key}=f,p=w.players[owner],s=w.store!,relation=s.market!.relation,map=new Map([[owner,idle],[driver,idle]])
 const physical=(store:typeof s)=>Object.values(store.roots).filter(r=>r.id.startsWith(v.id+'/')).flatMap(r=>r.contents).sort(),oldIDs=physical(s),created=npc.created;assert.equal(npc.phase,'waiting')
 act(w,owner,'fourth-talk');act(w,owner,'fourth-follow');const seen=npc.found;assert.ok(npc.leader===owner&&seen!==undefined)
 let walked=0,maxStep=0
 function step(input:Input=idle){const old={...npc};map.set(owner,input);tick(w,map);if(npc.phase==='escorting'){const d=distance(old,npc);walked+=d;maxStep=Math.max(maxStep,d);assert.ok(d<=rescueSpeed/20+1e-6);if(d)assert.ok(traversable(scene,w,old,npc,'walk')&&!roadHullContains(v,npc,.31),'actual capsule outside real parked hull')}}
 function walk(target:Position){for(let n=0;n<1600;n++){const dx=target.x-p.x,dy=target.y-p.y,d=Math.hypot(dx,dy);if(d<.12)return;if(npc.phase==='escorting'&&distance(npc,p)>2.7){step();continue}step({...idle,x:dx/d,y:dy/d,slow:true})}assert.fail('actual escort owner path blocked '+JSON.stringify({p,target,npc,door:f.door}))}
 for(const q of f.approachPath.slice(1))walk(q);walk(f.end);for(let n=0;n<100&&distance(p,npc)>1.58;n++)step();walk(f.near);step();assert.ok(walked>1&&distance(npc,origin)>1)
 const offer=rescueTransportOffer(w,owner,npc);assert.ok(offer?.kind==='board'&&!offer.reason,JSON.stringify({offer,p,npc,door:f.door,local:localVehiclePoint(v,npc)}));assert.ok(roadDoorCandidates(v,npc).includes(offer.seat));assert.ok(!rescueTransportOffer(w,driver,npc));const stale=offer.subject
 act(w,owner,'fourth-ride-board');assert.equal(npc.phase,'riding');const seat=npc.ride!.seat;assert.equal(v.rescueSeat,seat);assert.ok(roadSeatTaken(v,seat));assert.equal(roadSeatOccupant(v,seat),'');assert.equal(roadCount(v),1);assert.ok(roadSeats(v).every(a=>!a));assert.equal(Object.keys(w.players).length,2);assert.equal(npc.x,v.x);assert.equal(npc.y,v.y);assert.equal(npc.motion.pace,0);assert.match(useRescueTransport(w,owner,stale),/изменилось/);assert.equal(npc.completed,undefined);assert.equal(s.market!.relation,relation)
 // A stopped minibus with the NPC but no driver legitimately permits
 // ordinary rear cargo access. Same real saved stock and rider must restore.
 const cargoSave=restore(JSON.parse(JSON.stringify(w)),w.region,scene),cargoCar=cargoSave.roadVehicles!.find(a=>a.id===v.id)!,cargoOwner=cargoSave.players[owner],cargoRoot=cargoSave.store!.roots[roadCargoKey(cargoCar)]
 cargoOwner.online=true;Object.assign(cargoOwner,roadCargoRear(cargoCar));assert.ok(roadCargoPoint(cargoSave,owner,cargoCar));assert.equal(search(cargoSave,owner,{v:1,type:'Search',commandId:'actual-parked-rescue-cargo',inputSeq:1,from:ref(cargoRoot),option:'0'}),'')
 assert.equal(cargoCar.cargoOpen,true);const cargoRestored=restore(JSON.parse(JSON.stringify(cargoSave)),w.region,scene);assert.equal(cargoRestored.roadVehicles!.find(a=>a.id===v.id)!.cargoOpen,true);assert.equal(rescueAt(cargoRestored)!.phase,'riding');assert.equal(rescueAt(cargoRestored)!.ride!.seat,seat);assert.ok(verify(cargoRestored.store!))
 // Ordinary Z/board cannot assign the reserved slot, including another
 // actual human using the same real shared rear door.
 walk(roadDoorPoint(v,2));assert.equal(boardRoad(w,owner,v,seat,v.revision),false);const own=roadDoorSeat(v,p)!;assert.ok(own>=2&&own!==seat);assert.ok(boardRoad(w,owner,v,own,v.revision));assert.equal(roadSeat(w,owner)?.seat,own);assert.ok(!switchRoadSeat(w,owner,v,own,seat,v.revision));const reserved=roomOptions(w,owner).find(o=>o.op==='road-seat-'+seat);assert.match(reserved!.reason!,/занято выжившим/);assert.ok(!roomOptions(w,owner).some(o=>o.op==='seat-swap-offer-'+seat))
 assert.ok(boardRoad(w,driver,v,0,v.revision));assert.equal(roadCount(v),3)
 const publicCommon=commonState(w);assert.equal(Object.hasOwn(publicCommon.campaign,'fourthBed'),false);assert.equal(publicCommon.roadVehicles!.find(a=>a.id===v.id)?.rescueSeat,seat);assert.equal(publicCommon.roadVehicles!.find(a=>a.id===v.id)?.rearPassengers?.[seat-2],'')
 const privateFrame=JSON.parse(worldFrame(w,owner));assert.equal(privateFrame.fourthBed?.ride?.seat,seat);assert.equal(privateFrame.fourthBed?.leader,undefined);assert.equal(privateFrame.fourthBed?.transport,undefined)
 const from={...v};map.set(owner,idle);map.set(driver,{...idle,...key});let n=0
 for(;n<70&&distance(v,from)<4;n++){tick(w,map);assert.equal(npc.x,v.x);assert.equal(npc.y,v.y);assert.equal(npc.motion.pace,0)}
 assert.ok(distance(v,from)>3&&v.speed>0);assert.ok(!leaveRoad(w,owner));assert.equal(npc.completed,undefined)
 map.set(driver,{...idle,resist:true});for(let i=0;i<80&&v.speed!==0;i++){tick(w,map);assert.equal(npc.x,v.x);assert.equal(npc.y,v.y)}assert.equal(v.speed,0);const travelled=distance(v,from);assert.ok(travelled>3);const raw=JSON.parse(JSON.stringify(w))
 // Final saved actual ride is strict: no double slot, no missing vehicle,
 // no position mismatch or forged seat reservation.
 for(const mutate of [(a:World)=>{a.roadVehicles!.find(x=>x.id===v.id)!.rescueSeat=7},(a:World)=>{a.campaign.fourthBed!.x+=.5},(a:World)=>{delete a.campaign.fourthBed!.ride},(a:World)=>{Object.assign(a.campaign.fourthBed!.ride!,{fake:true})},(a:World)=>{a.roadVehicles!.find(x=>x.id===v.id)!.rearPassengers![seat-2]=driver}]){
  const bad=structuredClone(raw) as World;mutate(bad);assert.throws(()=>restore(bad,w.region,scene))
 }
 const restored=restore(structuredClone(raw),w.region,scene),r=rescueAt(restored)!,car=restored.roadVehicles!.find(a=>a.id===v.id)!
 assert.equal(r.phase,'riding');assert.equal(r.created,created);assert.equal(r.found,seen);assert.equal(r.origin,npc.origin);assert.equal(r.ride!.vehicle,v.id);assert.equal(car.rescueSeat,seat);assert.equal(roadCount(car),1);assert.equal(distance(r,car),0);assert.ok(roadSeats(car).every(x=>!x));assert.ok(verify(restored.store!));assert.deepEqual(physical(restored.store!),oldIDs)
 // Separate actual restore with prior helper disconnected. Existing
 // owner returns to the real side exit; another online helper cannot take
 // over while the original is present. If owner remains offline, a real
 // nearby helper may let the survivor out but no automatic escort claim.
 restored.players[owner].online=true;const hero=restored.players[owner],point=roadDoorPoint(car,2)
 const actualExitStart={...hero};if(!roadDoorCandidates(car,hero).includes(2)){for(let i=0;i<160&&distance(hero,point)>.10;i++){const dx=point.x-hero.x,dy=point.y-hero.y,d=Math.hypot(dx,dy);tick(restored,new Map([[owner,{...idle,x:dx/d,y:dy/d,slow:true}]]))}}
 const exit=rescueRearExitPoint(restored,car,seat);assert.ok(exit&&rescueTransportOffer(restored,owner,r)?.kind==='exit'&&!rescueTransportOffer(restored,owner,r)?.reason,JSON.stringify({hero,point,actualExitStart,exit,offer:rescueTransportOffer(restored,owner,r)}))
 const offline=restore(structuredClone(raw),w.region,scene),offlineCar=offline.roadVehicles!.find(a=>a.id===v.id)!,other=offline.players[driver]
 // Isolated prior-save helper start, same already proved real reachable door.
 Object.assign(other,{x:hero.x,y:hero.y,level:0,track:undefined});other.online=true;assert.ok(rescueTransportOffer(offline,driver,rescueAt(offline)!)?.kind==='exit');act(offline,driver,'fourth-ride-exit');assert.equal(rescueAt(offline)!.phase,'waiting');assert.equal(rescueAt(offline)!.leader,undefined);assert.equal(offlineCar.rescueSeat,undefined)
 act(restored,owner,'fourth-ride-exit');assert.equal(r.phase,'escorting');assert.equal(r.leader,owner);assert.equal(r.ride,undefined);assert.equal(car.rescueSeat,undefined);assert.equal(distance(r,exit),0);assert.ok(!roadHullContains(car,r,.32));const local=localVehiclePoint(car,r);assert.ok(local.y< -roadPrototype('minibus').bounds.halfWidth);assert.equal(r.completed,undefined);assert.equal(restored.store!.market!.relation,relation);assert.ok(verify(restored.store!))
 console.log('ROTLINE_REAL_MINIBUS_RESCUE '+JSON.stringify({origin:npc.origin,road:f.road,vehicle:v.id,realEscortWalk:walked,maxWalkStep:maxStep,seat,actualHumanSeat:own,realDriveMetres:travelled,realExitLocal:local,sameNPC:true,sameItems:true,noFakePlayer:true,staleDenied:true,occupiedDenied:true,restart:true,otherOfflineHelperWaiting:true,parkedCargoRestore:true,noReward:true}))
})
