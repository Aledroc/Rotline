import test from 'node:test'
import assert from 'node:assert/strict'
import {roadDoors,roadDoor,roadDoorPanel,roadDoorTransform,doorSideY,roadDoorBlocksMove,panelHitsHull,roadDoorBlocksHull,movedRoadPane,validRoadDoorState,roadDoorGap} from '../worldgen/road-door-geometry.ts'
import {roadKinds,roadPrototype,hullOverlap,roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadDoorFixture,doorAt,doorApproach} from './road-door-fixture.ts'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorReach,roadDoorSweepReason,setRoadDoor} from '../inventory/road-door.ts'
import {roadDoorPoint,boardRoad,leaveRoad} from '../worldgen/road-control.ts'
import {setRoadLock} from '../inventory/road-lock.ts'
import {move,verify} from '../inventory/ledger.ts'
import {personal,refresh} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import {roadWindowRead,nearRoadWindow} from '../worldgen/road-windows.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {view} from '../inventory/access.ts'
import {carObstruction} from '../worldgen/scene.ts'
const fake=(kind:RoadVehicle['kind']):RoadVehicle=>({id:'road/'+kind+'/1',kind,x:0,y:0,yaw:0,level:0,speed:0,driver:'',passenger:'',revision:0,condition:83,fuelMl:12000})
const eq=(a:number,b:number)=>Math.abs(a-b)<1e-8

test('33 actual unique native entrances across 11 models, one shared right minibus slide, 2 shared minivan sliders; exact panel transfer and no fixed/rear ghost door',()=>{
 let count=0
 for(const kind of roadKinds){const doors=roadDoors(kind),seats=roadPrototype(kind).seats;count+=doors.length;assert.equal(new Set(doors.map(d=>d.doorX+'/'+d.side)).size,doors.length);assert.deepEqual(doors.flatMap(d=>d.seatIndices).sort((a,b)=>a-b),seats.map((_,i)=>i));for(const d of doors){
  const y=doorSideY(kind)*d.side,a=[d.front,y,d.belt] as const,b=[d.back,y,d.belt] as const,aa=roadDoorTransform(kind,d,a),bb=roadDoorTransform(kind,d,b);assert.ok(eq(Math.hypot(a[0]-b[0],a[1]-b[1]),Math.hypot(aa[0]-bb[0],aa[1]-bb[1])));assert.ok(d.side*bb[1]>d.side*b[1]);assert.ok(roadDoorGap(kind,d).lower.length===(kind==='sedan'&&d.row===1?5:4))
  if(d.mode==='hinge')assert.deepEqual(aa,a);else {assert.ok(aa[0]<a[0]&&bb[0]<b[0]);assert.ok(eq(aa[1],bb[1]))}
  const v=fake(kind);assert.ok(validRoadDoorState(v));v.openDoors=[d.slot];assert.ok(validRoadDoorState(v));assert.ok(movedRoadPane(v,`${d.row}-${d.side===1?'left':'right'}`));assert.ok(!movedRoadPane(v,`${d.row}-${d.side===1?'right':'left'}`));v.locked=true;assert.ok(!validRoadDoorState(v))
 }}assert.equal(count,33);assert.equal(roadDoors('minibus').length,3);assert.equal(roadDoor('minibus',2)!.mode,'slide');assert.equal(roadDoor('minibus',2)!.seatIndices.length,6);assert.equal(roadDoors('minivan').filter(x=>x.mode==='slide').length,2);assert.equal(roadDoors('sedan').length,4);console.log('33 genuine native distinct body doors, exact shared seat-to-door mapping and rigid hinge/slider transforms.')
})

test('actual leaf collision only on opened segment, no giant hull: same-deck pedestrian/cart and oriented car clearance, escape from already-touching point',()=>{
 const v=fake('sedan'),d=roadDoor('sedan',0)!,s=roadDoorPanel(v,d),m={x:(s.a.x+s.b.x)/2,y:(s.a.y+s.b.y)/2,level:0},len=Math.hypot(s.a.x-s.b.x,s.a.y-s.b.y),nx=(s.b.y-s.a.y)/len,ny=-(s.b.x-s.a.x)/len,p={x:m.x-.7*nx,y:m.y-.7*ny,level:0},q={x:m.x+.7*nx,y:m.y+.7*ny,level:0}
 assert.ok(!roadDoorBlocksMove(v,p,q,.32));v.openDoors=[0];assert.ok(roadDoorBlocksMove(v,p,q,.32));assert.ok(roadDoorBlocksMove(v,p,q,.55));assert.ok(!roadDoorBlocksMove(v,{...p,level:1},{...q,level:1},.32));assert.ok(!roadDoorBlocksMove(v,m,q,.32));assert.ok(!roadDoorBlocksMove(v,{x:10,y:10,level:0},{x:11,y:11,level:0},.32));assert.ok(panelHitsHull(s,{...m,yaw:1.1},{halfLength:.35,halfWidth:.35}));assert.ok(roadDoorBlocksHull(v,{...m,yaw:1.1},{halfLength:.35,halfWidth:.35}));assert.ok(!roadDoorBlocksHull(v,{x:30,y:0,level:0,yaw:0},{halfLength:2,halfWidth:1}));assert.ok(!roadDoorBlocksHull(v,{...m,level:1,yaw:0},{halfLength:2,halfWidth:1}))
})

test('actual OSM sedan and minibus independent hinge/slider, lock and boarding close leaves, stale actions and adjacent body/person clearance, restorable exact parked state',()=>{
 const {world:w,scene,a,b,first,firstSlot,second}=roadDoorFixture(['p','q']),s=w.store!,p=w.players.p,q=w.players.q,oldVan=structuredClone(s.van),glazing=structuredClone(s.roadWindows),ad=roadDoor('sedan',firstSlot)!,bd=roadDoor('minibus',2)!
 assert.equal(roadDoorReach(w,'p')!.door.slot,firstSlot);assert.equal(roadDoorReach(w,'q')!.door.slot,2);assert.equal(quickOptions(w,'p',view(w,'p'),false).options.find(r=>r.id==='road-door-toggle')?.label,'Открыть дверь')
 // Actual same-deck blocker at the final physical hinged leaf, not a
 // bigger car bounding rectangle. Clear before the genuine operation.
 const tip=roadDoorPanel(a,ad).b,block=w.players.block=spawnHero(w,'mechanic',2);Object.assign(block,tip);readyActor(w,'block');assert.match(roadDoorSweepReason(w,a,ad,true,'p'),/створки/);assert.ok(!setRoadDoor(w,'p',a,firstSlot,a.revision,true));assert.equal(a.openDoors,undefined);block.online=false
 // Existing physical vehicles cannot overlap the sweep, even when their
 // closed hulls individually fit. Test fixture only, restore original pose.
 const other=w.roadVehicles!.find(v=>v.kind==='hatchback')!,old=structuredClone(other),point=doorAt(a,0,ad.side*(roadBounds(a).halfWidth+roadBounds(other).halfWidth+.12));Object.assign(other,point,{yaw:a.yaw});assert.ok(!hullOverlap(a,roadBounds(a),other,roadBounds(other)));assert.match(roadDoorSweepReason(w,a,ad,true,'p'),/автомобиль/);Object.assign(other,old)
 const rev=a.revision;assert.ok(setRoadDoor(w,'p',a,firstSlot,rev,true));assert.deepEqual(a.openDoors,[firstSlot]);assert.ok(!setRoadDoor(w,'p',a,firstSlot,rev,false));assert.equal(nearRoadWindow(a,p),undefined,'moved pane is not at empty original doorway');assert.equal(roadWindowRead(w,a,firstSlot===0?'0-left':'0-right').condition,100);assert.ok(setRoadDoor(w,'q',b,2,b.revision,true));assert.deepEqual(b.openDoors,[2]);assert.equal(roadDoor('minibus',2)!.seatIndices.length,6);assert.ok(!movedRoadPane(b,'2-right'),'fixed different rear pane never moves with shared door');assert.deepEqual(s.roadWindows,glazing)
 const key=s.items[s.roadLocks![a.id]];assert.equal(move(s,key,personal(s,'p','pocket')).code,'');refresh(w,'p');assert.equal(setRoadLock(w,'p',a,'lock',a.revision,key),'');assert.ok(a.locked&&!a.openDoors);assert.ok(!setRoadDoor(w,'p',a,firstSlot,a.revision,true));assert.equal(setRoadLock(w,'p',a,'unlock',a.revision,key),'');Object.assign(p,first);assert.ok(setRoadDoor(w,'p',a,firstSlot,a.revision,true));assert.ok(boardRoad(w,'p',a,firstSlot,a.revision));assert.equal(a.openDoors,undefined);assert.equal(firstSlot===0?a.driver:a.passenger,'p');assert.ok(leaveRoad(w,'p',true))
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(saved.roadVehicles!.find(v=>v.id===b.id)!.openDoors,[2]);assert.equal(saved.roadVehicles!.find(v=>v.id===a.id)!.openDoors,undefined);assert.deepEqual(saved.store!.roadWindows,glazing);assert.deepEqual(saved.store!.van,oldVan);assert.ok(verify(saved.store!))
 const malformed=JSON.parse(JSON.stringify(w));malformed.roadVehicles.find((v:RoadVehicle)=>v.id===b.id).openDoors=[2,4];assert.throws(()=>restore(malformed,w.region,scene),/двери/);Object.assign(q,second);assert.ok(setRoadDoor(w,'q',b,2,b.revision,false));assert.equal(b.openDoors,undefined);console.log('Real Vaduz one independent sedan hinge and one six-seat minibus slider; body/person clearance, stale context, lock & board close, exact restart.')
})
