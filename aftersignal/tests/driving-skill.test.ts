import assert from 'node:assert/strict'
import test from 'node:test'
import {drivingSkillFixture} from './driving-skill-fixture.ts'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {loadCargo} from './vehicle-suspension-fixture.ts'
import {probeDirection,distance} from './road-density-fixture.ts'
import {restore} from '../persistence.ts'
import {roadShock,vanShock,shockKey,roadPayload,vanPayload,roughVehicleSurface,accumulateShockTravel,flushShockWear,impactShocks} from '../worldgen/vehicle-suspension.ts'
import {boardRoad,driveRoad,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {boardVan,driveVan,parkVan} from '../worldgen/van-control.ts'
import {burnVanFuel} from '../worldgen/van-resources.ts'
import {ground} from '../inventory/actors.ts'
import {move,verify} from '../inventory/ledger.ts'
import {cfg,type World} from '../sim.ts'
import {wheelSlots} from '../worldgen/van-wheels.ts'

const near=(a:number,b:number,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,'actual '+a+' differs from '+b)
test('Same native road path, actual physical cargo, skill7 changes only existing suspension surcharge and unloaded parity',()=>{
 const {world,scene,car,cargo,ratio,route,driver,peer}=drivingSkillFixture(['p','q']),serialized=JSON.stringify(world)
 const run=(skill:number,loaded:boolean,steps:number)=>{
  const w=restore(JSON.parse(serialized),world.region,scene),s=w.store!,v=w.roadVehicles!.find(v=>v.id===car.id)!,p=w.players[driver]
  p.online=true;w.players[peer].online=true;p.skills.driving.level=skill;assert.equal(w.players[peer].skills.driving.level,7)
  const root=s.roots[cargo.root.id],stock=root.contents.slice()
  if(!loaded){const floor=ground(s,p);for(const k of root.contents.slice())assert.equal(move(s,s.items[k],floor).code,'')}
  const r=roadPayload(w,v);assert.equal(r,loaded?ratio:0);assert.ok(boardRoad(w,driver,v,0,v.revision))
  let travel=0,base=0
  for(let i=0;i<steps;i++){
   const before={...v},rough=roughVehicleSurface(scene,v);w.t++
   driveRoad(w,driver,v,route.key,undefined,20)
   const m=distance(before,v);travel+=m;base+=m*(rough?.005:.001)
  }
  assert.ok(travel>.15);const end={x:v.x,y:v.y,yaw:v.yaw,speed:v.speed,fuel:v.fuelMl,remainder:v.fuelRemainder},shocks=s.roadShocks![v.id]
  parkRoad(v);assert.ok(leaveRoad(w,driver));const losses=wheelSlots.map(k=>100-roadShock(s,v,k)!.durability)
  for(const [i,k] of wheelSlots.entries())near(losses[i],base*(1+r*(skill>=7?.25:1))*(k.startsWith('f')?1.1:.9))
  assert.equal(shocks.wear,0);if(loaded)assert.deepEqual(root.contents,stock);assert.ok(verify(s))
  const restored=restore(JSON.parse(JSON.stringify(w)),world.region,scene);assert.deepEqual(restored.store!.roadShocks![v.id],shocks)
  for(const k of wheelSlots)assert.equal(roadShock(restored.store!,v,k)!.id,roadShock(s,v,k)!.id)
  return {travel,base,end,loss:losses[0],shocks:structuredClone(shocks),payload:r,other:Object.fromEntries(wheelSlots.map(k=>[k,roadShock(s,w.roadVehicles!.find(q=>q.id!==v.id)!,k)!.durability]))}
 }
 const novice=run(6,true,route.ticks),expert=run(7,true,route.ticks),empty6=run(6,false,12),empty7=run(7,false,12)
 assert.deepEqual(novice.end,expert.end);assert.equal(novice.travel,expert.travel);assert.ok(novice.travel>4)
 assert.ok(expert.loss<novice.loss);near(expert.loss/novice.loss,(1+ratio*.25)/(1+ratio));assert.deepEqual(novice.other,expert.other)
 assert.deepEqual(empty6.end,empty7.end);assert.equal(empty6.loss,empty7.loss);assert.equal(empty6.travel,empty7.travel)
 // Actual same native installed suspension IDs; the ordinary no-driver call
 // is the unchanged follower path. Expert observer cannot change wear.
 const w=restore(JSON.parse(serialized),world.region,scene),s=w.store!,v=w.roadVehicles!.find(v=>v.id===car.id)!,shock=s.roadShocks![car.id]
 w.players[driver].skills.driving.level=7
 accumulateShockTravel(w,v,shock,shockKey(car.id),5,true,ratio);flushShockWear(s,shock,shockKey(car.id))
 const followerLoss=100-roadShock(s,v,'fl')!.durability;near(followerLoss,5*.005*(1+ratio)*1.1)
 const before=roadShock(s,v,'fl')!.durability;impactShocks(w,shock,shockKey(car.id),8,true,false);assert.equal(before-roadShock(s,v,'fl')!.durability,13)
 console.log('ROTLINE_REAL_DRIVING_ROAD '+JSON.stringify({model:car.kind,ratio,novice,expert,empty6,empty7,followerLoss,impactUnchanged:true,exactMovementFuel:true,restore:true}))
})
test('Original native van uses the same skill7 physical cargo suspension-wear surcharge, not fuel/handling',()=>{
 const {world,scene,handle}=vanHeadlightFixture(['x','y']),s=world.store!
 loadCargo(world,'van/trunk','x');const ratio=vanPayload(world),route=probeDirection(world,scene,world.sites[1],undefined,true)!
 assert.ok(route?.key&&ratio>.74&&ratio<=.76);world.players.x.skills.driving.level=6;world.players.y.skills.driving.level=7
 const serialized=JSON.stringify(world),run=(skill:number)=>{
  const w=restore(JSON.parse(serialized),world.region,scene),p=w.players.x,st=w.store!,v=w.sites[1]
  p.online=true;p.skills.driving.level=skill;Object.assign(p,handle);assert.ok(boardVan(w,'x'))
  let travel=0,base=0
  for(let i=0;i<28;i++){
   const q={...v},rough=roughVehicleSurface(scene,v);w.t++;driveVan(w,'x',route,undefined,cfg.drive,20)
   const m=distance(v,q);travel+=m;base+=m*(rough?.005:.001);assert.ok(burnVanFuel(w,m,20))
  }
  assert.ok(travel>.5)
  const end={x:v.x,y:v.y,yaw:v.yaw,speed:v.speed,fuel:st.van.fuel,remainder:st.van.fuelRemainder},prior=st.van.shocks!.mounted
  parkVan(w);const loss=100-vanShock(st,'fl')!.durability
  near(loss,base*(1+ratio*(skill>=7?.25:1))*1.1);assert.ok(verify(st))
  const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(saved.store!.van.shocks!.mounted,prior);near(100-vanShock(saved.store!,'fl')!.durability,loss)
  return {travel,base,end,loss,payload:ratio}
 }
 const novice=run(6),expert=run(7)
 assert.deepEqual(novice.end,expert.end);assert.equal(novice.travel,expert.travel);assert.ok(expert.loss<novice.loss);near(expert.loss/novice.loss,(1+ratio*.25)/(1+ratio))
 console.log('ROTLINE_REAL_DRIVING_VAN '+JSON.stringify({novice,expert,physicalPayload:ratio,exactMovementFuel:true,restore:true}))
})
