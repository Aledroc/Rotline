import test from 'node:test'
import assert from 'node:assert/strict'
import {bicycleMotionFixture} from './bicycle-motion-fixture.ts'
import {ownBikeBasis,previewBicycle,bicycleCorrectionSafe,bicyclePreviewLead,type BikeVisualPose} from '../network/preview-bicycle.ts'
import {roadPrediction} from '../network/road-prediction.ts'
import {bicycleInteraction,driveBicycle,leaveBicycle} from '../worldgen/bicycle-control.ts'
import {bicyclePhysics} from '../worldgen/bicycle-state.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
import {worldFrame,commonState} from '../inventory/public.ts'
import {hullOverlap,roadBounds} from '../worldgen/road-vehicle-state.ts'
import type {World} from '../sim.ts'
const neutral={x:0,y:0,resist:false}
test('Actual public bike anchor and native fixed-step parity, warm/same actor/revision/healthy guards, no extra packets or state',()=>{
 const {w,scene,bike,owner,peer,key,parked}=bicycleMotionFixture(['a','b']),p=w.players[owner],client={...scene,warm:new Set(cells(around(bike,128)))}
 assert.ok(bicycleInteraction(w,owner)?.run());assert.equal(Object.hasOwn(JSON.parse(worldFrame(w,owner)),'roadMotion'),false);assert.equal(Object.hasOwn(commonState(w),'roadMotion'),false)
 let checks=0,stopped=false,peak=0
 for(let n=0;n<150;n++){
  const pub=JSON.parse(worldFrame(w,owner)) as World,c=ownBikeBasis(pub,owner,client);assert.ok(c);assert.equal(ownBikeBasis(pub,peer,client),undefined)
  const before=JSON.stringify(pub),ctrl=n<25||n>=42?{...key,resist:false}:n<30?neutral:{...neutral,resist:true},next=previewBicycle(client,pub,c.car,c.basis,c.basis.pose,ctrl,50);assert.ok(next);assert.equal(JSON.stringify(pub),before)
  const prior={...bike};w.t++;driveBicycle(w,owner,ctrl,undefined,20);checks++;peak=Math.max(peak,bike.speed);assert.ok(distance(bike,next)<1e-8&&Math.abs(bike.speed-next.speed)<1e-8&&Math.abs(bike.yaw-next.yaw)<1e-8&&Math.abs(p.motion.step-(next.pedal??0))<1e-8,'same actual native fixed-step pose and pedal');assert.ok(!hullOverlap(next,bicyclePhysics,parked,roadBounds(parked)))
  if(n>45&&prior.speed>1&&bike.speed===0){stopped=true;break}
 }
 assert.ok(stopped&&checks>45&&peak>2.5,'same native physical obstruction');const pub=JSON.parse(worldFrame(w,owner)) as World,c=ownBikeBasis(pub,owner,client)!;assert.ok(c)
 assert.ok(!ownBikeBasis(pub,owner,{...client,warm:new Set()}));for(const mutate of [(a:World)=>a.players[owner].energy=31.9,(a:World)=>a.players[owner].winded=true,(a:World)=>a.players[owner].body[6].trauma=45,(a:World)=>a.bicycle!.rider=peer,(a:World)=>{a.mobs.push({x:bike.x,y:bike.y,hp:100,cool:0,uid:'real-test-pending',grab:{target:owner,locked:false,windupUntil:a.t+10}})}]){const changed=structuredClone(pub);mutate(changed);assert.equal(ownBikeBasis(changed,owner,client),undefined)}
 const old=structuredClone(pub);old.bicycle!.revision++;assert.equal(previewBicycle(client,old,old.bicycle!,c.basis,c.basis.pose,{...key,resist:false},50),undefined)
 console.log('ROTLINE_BIKE_PREVIEW_PARITY '+JSON.stringify({checks,peak,actualHull:true,phaseExact:true,privateNoPacket:true,warmGraspEnergySeatGuards:true}))
})
test('Same bounded road visual clock for local bike before ACK, coasts/brakes, hold after 200ms, exact geometric lead and seat fence',()=>{
 const {w,scene,bike,owner,key}=bicycleMotionFixture(['a','b']);assert.ok(bicycleInteraction(w,owner)?.run());const pub=JSON.parse(worldFrame(w,owner)) as World,client={...scene,warm:new Set(cells(around(bike,128)))},c=ownBikeBasis(pub,owner,client)!;assert.ok(c)
 const clock=roadPrediction(),meta={basis:c.basis,serial:1,life:1,topology:'same'},advance=(p:BikeVisualPose,d:typeof neutral,dt:number)=>previewBicycle(client,pub,c.car,c.basis,p,d,dt),guard=(a:BikeVisualPose,b:BikeVisualPose)=>bicycleCorrectionSafe(client,pub,c.car,c.basis,a,b)
 clock.record(1,neutral,0);clock.accept(meta,1,0);assert.ok(clock.pose(0,advance,guard));clock.record(2,{...key,resist:false},0)
 for(let t=16;t<144;t+=16)clock.pose(t,advance,guard);const moving=clock.pose(144,advance,guard) as BikeVisualPose;assert.ok(moving&&moving.speed>.35&&distance(moving,bike)>.025&&moving.pedal!==c.basis.pose.pedal)
 clock.record(3,neutral,145);const coast=clock.pose(165,advance,guard)!;assert.ok(coast.speed<moving.speed&&coast.speed>0);clock.record(4,{...neutral,resist:true},166);const braking=clock.pose(185,advance,guard)!;assert.ok(braking.speed<coast.speed&&braking.speed>=0)
 const capped=clock.pose(201,advance,guard)!;assert.ok(distance(capped,bike)<=bicyclePreviewLead);assert.deepEqual(clock.pose(510,advance,guard),capped);assert.equal(clock.active(510),false);clock.suspend(511);assert.equal(clock.pose(512,advance,guard),undefined);assert.equal(bike.speed,0);assert.ok(leaveBicycle(w,owner));assert.equal(ownBikeBasis(JSON.parse(worldFrame(w,owner)),owner,client),undefined)
 console.log('ROTLINE_BIKE_PREVIEW_CLOCK '+JSON.stringify({held144:distance(moving,bike),speed144:moving.speed,coast:coast.speed,brake:braking.speed,hold510:true,lead:bicyclePreviewLead,finalAuthorityExact:true}))
})
