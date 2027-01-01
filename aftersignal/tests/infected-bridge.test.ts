import assert from 'node:assert/strict'
import test from 'node:test'
import {bridgeFixture,physicalStep,sameDeck} from './infected-bridge-fixture.ts'
import {direction} from '../infected/navigation.ts'
import {detect} from '../infected/perception.ts'
import {search} from '../infected/search.ts'
import {trackedLane,streetsOf,nextSurface,trackOf} from '../worldgen/transport.ts'
import {traversable,waterAt,type Position} from '../worldgen/scene.ts'
import {axis,offset,lerp,segmentDistance2} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {hear} from '../sound/propagation.ts'
import {restore} from '../persistence.ts'
import {worldFrame} from '../inventory/public.ts'
import {verify} from '../inventory/ledger.ts'
import {followStock} from '../infected/origin.ts'
import {tick,type Mob,type Input} from '../sim.ts'
const idle={x:0,y:0,run:false,slow:false}
function run(f:ReturnType<typeof bridgeFixture>,m:Mob,target:Position,n=320){const {w,scene,bridge}=f;let entered=false,exited=false,travel=0,steps=0;for(let i=0;i<n;i++){w.t++;const d=direction(w,m,target);if(d)travel+=physicalStep(w,scene,m,{x:m.x+d.x,y:m.y+d.y,level:m.level});if(m.track){assert.equal(m.track.lane,bridge.lane.id,'actual route uses exact mapped foot bridge');assert.equal(trackedLane(scene,m)?.id,bridge.lane.id);entered=true;steps++}else if(entered)exited=true;if(sameDeck(m,target)&&distance(m,target)<.23)break}return {entered,exited,travel,steps,remaining:distance(m,target)}}
test('Actual mapped pedestrian bridge crosses true water using only existing connected lane and validated physical movement; closed route denied and reopening valid',()=>{
 const f=bridgeFixture(['p','q'],2),{w,scene,bridge,bodies}=f,m=bodies[0],target=bridge.end
 assert.ok(bridge.lane.bridge&&bridge.lane.foot&&bridge.lane.za===0&&bridge.lane.zb===0);assert.ok(waterAt(scene,lerp(bridge.entry,bridge.exit,.5)));assert.equal(traversable(scene,w,m,target),false)
 w.geo!.blocked.push(bridge.lane.id);const blocked=run(f,m,target,100);assert.equal(blocked.entered,false);assert.equal(m.track,undefined);assert.ok(!waterAt(scene,m,.31));w.geo!.blocked.length=0
 const actual=run(f,m,target,370);assert.ok(actual.entered&&actual.exited&&actual.remaining<.25&&actual.steps>40,JSON.stringify({bridge:bridge.lane.id,actual,blocked,m,target}));assert.ok(actual.travel>=bridge.lane.meters);assert.equal(m.track,undefined)
 // The other individual uses the same legal route without sharing its actual
 // position. No teleport, no water stepping, no new actor/stock identity.
 const original=bodies[1].uid,stock=bodies[1].lootRoot;const other=run(f,bodies[1],target);assert.ok(other.entered&&other.exited&&other.remaining<.25);assert.equal(bodies[1].uid,original);assert.equal(bodies[1].lootRoot,stock)
 console.log('ROTLINE_REAL_BRIDGE_ROUTE '+JSON.stringify({bridge:bridge.lane.id,length:bridge.lane.meters,width:bridge.lane.width,entryNode:bridge.lane.from,exitNode:bridge.lane.to,ground:[bridge.startRoad.id,bridge.endRoad.id],blocked,actual,other,physical:true}))
})
test('Private actual deck cue/last-seen receipt retained and exact restart, no hidden target or fictitious track',()=>{
 const f=bridgeFixture(['p','q'],2),{w,scene,bridge,bodies}=f,m=bodies[0],z=bodies[1],p=w.players.p
 const actualCue={...bridge.mid,seq:w.eventSerial+1,t:w.t,type:'step',radius:20},arrival=hear(w,actualCue,z,true);assert.ok(arrival&&!arrival.gate&&distance(arrival,bridge.mid)<1e-6);assert.deepEqual(arrival.track,bridge.mid.track);const fake=hear(w,{...actualCue,track:{lane:'not-a-native-lane',deck:1}},z,true);assert.equal(fake?.track,undefined)
 // A real listener follows the actual remembered deck source even though the
 // player encountered on that deck is no longer online.
 const heard=run(f,z,{...bridge.mid},330);assert.ok(heard.entered&&sameDeck(z,bridge.mid)&&heard.remaining<.25,JSON.stringify(heard));const zTrack=z.track;assert.equal(zTrack?.lane,bridge.lane.id)
 // Known starting positions on the physical validated bridge from the preflight.
 Object.assign(p,bridge.mid,{online:true});const forward=axis(bridge.entry,bridge.exit),near={...offset(bridge.mid,forward,-.65),level:0,track:{...bridge.mid.track!}};assert.ok(trackedLane(scene,near));Object.assign(m,near);m.sight={yaw:Math.atan2(forward.y,forward.x),progress:{p:1}};w.players.q.online=false;assert.equal(detect(w,m),'p');assert.deepEqual(m.sight.last?.track,bridge.mid.track)
 assert.ok(m.sight.last);const saved=structuredClone(m.sight.last);p.online=false;for(const m of w.mobs)followStock(w,m);const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene),body=restored.mobs.find(a=>a.uid===m.uid)!;assert.deepEqual(body.sight?.last,saved);assert.equal(body.track?.lane,bridge.lane.id);assert.ok(verify(restored.store!));const publicMob=JSON.parse(worldFrame(restored,'p')).mobs.find((a:{uid:string})=>a.uid===m.uid);assert.ok(!publicMob.sight&&!publicMob.heard)
 // Starting further along the actual lane, the only path intent remains the
 // remembered point, not the current hidden or disconnected player location.
 Object.assign(body,offset(bridge.mid,forward,-2));assert.ok(trackedLane(scene,body));assert.deepEqual(search(restored,body),saved)
 console.log('ROTLINE_REAL_TRACK_MEMORY '+JSON.stringify({bridge:bridge.lane.id,heard,track:saved.track,restored:true,private:true,fakeDenied:true}))
})
test('Real geometric overpass intersection with no OSM shared node never grants deck and same ground navigation retains physical authority',()=>{
 const f=bridgeFixture(['p','q'],1),{scene,w}=f,g=streetsOf(scene),raised=g.byLane.get('osm/way/243055703/1')!,ground=g.byLane.get('osm/way/529794574/1')!;assert.ok(raised.bridge&&ground.level===0&&raised.from!==ground.from&&raised.from!==ground.to&&raised.to!==ground.from&&raised.to!==ground.to)
 const here={x:1092.3534631277769,y:728.6440489326822,level:0};assert.ok(segmentDistance2(here,here,raised.a,raised.b)<.002&&segmentDistance2(here,here,ground.a,ground.b)<.002)
 const u=axis(ground.a,ground.b),before={...offset(here,u,-.25),level:0},after={...offset(here,u,.25),level:0};assert.ok(traversable(scene,w,before,after));assert.equal(nextSurface(scene,w,before,after),undefined)
 const m:Mob={...before,hp:100,cool:0};const across=direction(w,m,after);assert.ok(across);physicalStep(w,scene,m,after);assert.equal(m.track,undefined)
 const upper={...here,track:trackOf(raised)};assert.ok(trackedLane(scene,upper));assert.equal(traversable(scene,w,m,upper),false);const old={...m};const d=direction(w,m,upper);if(d)physicalStep(w,scene,m,{x:m.x+d.x,y:m.y+d.y});assert.equal(m.track,undefined,'no geometric deck snap onto unrelated crossing');assert.ok(distance(old,m)<=1.35/20+1e-6)
 console.log('ROTLINE_REAL_UNCONNECTED_OVERPASS '+JSON.stringify({ground:ground.id,raised:raised.id,actualSameXY:here,physicalDeckDenied:true}))
})
