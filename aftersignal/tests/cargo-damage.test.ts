import test from 'node:test'
import assert from 'node:assert/strict'
import {cargoDamageFixture,at} from './cargo-damage-fixture.ts'
import {cargoBlockedVolume,cargoUsableVolume,cargoRearDamage,cargoBlockLimit,validCargoBlock} from '../inventory/cargo-volume.ts'
import {impactCargoRear} from '../inventory/cargo-damage.ts'
import {cargoRepairView,repairCargoVolume} from '../inventory/cargo-damage-service.ts'
import {roadCargoRear,roadCargoPoint} from '../inventory/road-cargo.ts'
import {boardRoad,leaveRoad} from '../worldgen/road-control.ts'
import {boardVan,leaveVan} from '../worldgen/van-control.ts'
import {roadBounds,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {roadPayload,vanPayload} from '../worldgen/vehicle-suspension.ts'
import {vehicleBayApproach} from '../inventory/van-cargo.ts'
import {clear,tick,type Input,type World} from '../sim.ts'
import {move,mass,used,verify,rootOf} from '../inventory/ledger.ts'
import {ground,refresh} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import type {Root} from '../inventory/model.ts'
import {commonFrame} from '../inventory/public.ts'
const idle={x:0,y:0,run:false,slow:false},dist=(a:{x:number,y:number},b:{x:number,y:number})=>Math.hypot(a.x-b.x,a.y-b.y)
type Fixture=ReturnType<typeof cargoDamageFixture>
function driveRear(f:Fixture,id:string,route:Fixture['carRoute'],root:Root,v?:RoadVehicle){
 const w=f.world,vehicle=v??w.sites[1],s=w.store!,massBefore=mass(s,root),volumeBefore=used(s,root),before=root.contents.slice(),payload=v?roadPayload(w,v):vanPayload(w)
 assert.equal(root.cargoBlocked,undefined);assert.ok(v?boardRoad(w,id,v,0,v.revision):boardVan(w,id))
 const input=new Map<string,Input>(f.ids.map(id=>[id,{...idle}]));input.set(id,{...idle,...route.key});let peak=0
 for(let i=0;i<180&&!root.cargoBlocked;i++){tick(w,input);peak=Math.max(peak,-(vehicle.speed??0))}
 assert.ok(peak>3.1,JSON.stringify({peak,route}));assert.equal(vehicle.speed,0);assert.ok(root.cargoBlocked&&root.cargoBlocked>0);assert.ok(used(s,root)>cargoUsableVolume(root));assert.equal(used(s,root),volumeBefore);assert.deepEqual(root.contents,before);assert.equal(mass(s,root),massBefore);assert.equal(v?roadPayload(w,v):vanPayload(w),payload);const blocked=root.cargoBlocked,revision=root.rev
 for(let i=0;i<30;i++)tick(w,input);assert.equal(root.cargoBlocked,blocked);assert.equal(root.rev,revision);assert.deepEqual(root.contents,before)
 const crash={...vehicle};input.set(id,{...idle,...route.forward});for(let i=0;i<180&&dist(vehicle,crash)<4.65;i++)tick(w,input);assert.ok(dist(vehicle,crash)>=4.65);input.set(id,{...idle,resist:true});for(let i=0;i<150&&vehicle.speed!==0;i++)tick(w,input);assert.equal(vehicle.speed,0);assert.ok(v?leaveRoad(w,id):leaveVan(w,id));assert.ok(verify(s))
 return {id:v?.id??'van',physicalReverseKmh:peak*3.6,blocked,baseMl:root.capacityMl,usableMl:cargoUsableVolume(root),usedMl:volumeBefore,overflowMl:volumeBefore-cargoUsableVolume(root),contents:before,physicalMass:massBefore,rearOnly:true,sameContactNoRepeat:true}
}
test('actual OSM sedan and original van reverse swept rear hits block volume, identical physical cargo stays valid above usable limit; exact damaged restart and finite rear restoration',()=>{
 const f=cargoDamageFixture(['p','q']),{world:w,scene,v,carFill,vanFill,carRoute,vanRoute,stock}=f,s=w.store!,vanFront=s.van.frontBody
 // Real forward/false rear callback cannot create cargo damage.
 assert.equal(impactCargoRear(w,v,5,true),0);assert.equal(impactCargoRear(w,v,-5,false),0);assert.equal(carFill.root.cargoBlocked,undefined)
 const a=driveRear(f,'p',carRoute,carFill.root,v);assert.equal(vanFill.root.cargoBlocked,undefined);const b=driveRear(f,'q',vanRoute,vanFill.root);assert.equal(s.van.frontBody,vanFront);assert.ok(a.blocked>0&&b.blocked>0)
 const snapshot=JSON.parse(JSON.stringify(w)),r=restore(snapshot,w.region,scene),rs=r.store!,car=r.roadVehicles!.find(x=>x.id===v.id)!;assert.ok(verify(rs));assert.deepEqual(rs.roots[carFill.root.id].contents,a.contents);assert.deepEqual(rs.roots[vanFill.root.id].contents,b.contents);assert.equal(rs.roots[carFill.root.id].cargoBlocked,a.blocked);assert.equal(rs.roots[vanFill.root.id].cargoBlocked,b.blocked)
 const results=[]
 for(const [i,result] of [a,b].entries()){
  const id=f.ids[i],p=r.players[id],root=rs.roots[i?vanFill.root.id:carFill.root.id],vehicle=i?r.sites[1]:car,half=i?vanPhysics.halfLength:roadBounds(car).halfLength,point=at(vehicle,-half-.54,0);p.online=true;Object.assign(p,point);assert.ok(clear(r,p)&&vehicleBayApproach(r,id,root.id));const rv=cargoRepairView(r,id)!;assert.ok(rv);assert.equal(rv.root,root.id);assert.equal(rv.blocked,result.blocked)
  const probe=rs.items[stock[i].probe.id],before=probe.parent,ids=root.contents.slice();assert.equal(move(rs,probe,root).code,'CARGO_BLOCKED');assert.equal(probe.parent,before);assert.deepEqual(root.contents,ids)
  const floor=ground(rs,p),unloaded:string[]=[];for(const k of (i?vanFill:carFill).crates){if(used(rs,root)+470<=cargoUsableVolume(root))break;const crate=rs.items[k];assert.equal(move(rs,crate,floor).code,'');assert.equal(crate.parent,floor.id);unloaded.push(k)}assert.ok(used(rs,root)<cargoUsableVolume(root));assert.equal(move(rs,probe,root).code,'');assert.equal(probe.parent,root.id);refresh(r,id)
  const metal=rs.items[stock[i].metal.id],beforeDamage=root.cargoBlocked!,oldCondition=i?rs.van.frontBody:car.condition,exact=cargoRepairView(r,id)!;assert.notEqual(repairCargoVolume(r,id,metal,rv.option),'');assert.equal(rs.items[metal.id],metal);assert.ok(quickOptions(r,id,view(r,id),false).options.find(o=>o.id==='cargo-volume-repair')?.action)
  // Not at the front/another vehicle. Exact same stock and token remain.
  const nose=at(vehicle,half+.54,0);Object.assign(p,nose);assert.equal(cargoRepairView(r,id),undefined);assert.notEqual(repairCargoVolume(r,id,metal,exact.option),'');Object.assign(p,point);const original=root.contents.slice();assert.equal(repairCargoVolume(r,id,metal,cargoRepairView(r,id)!.option),'');assert.equal(rs.items[metal.id],undefined);assert.equal(rs.items[stock[i].fastener.id],undefined);assert.ok((root.cargoBlocked??0)<beforeDamage);assert.deepEqual(root.contents,original);assert.equal(i?rs.van.frontBody:car.condition,oldCondition);assert.equal(cargoUsableVolume(root),root.capacityMl);assert.ok(verify(rs));results.push({id:result.id,blockedBefore:beforeDamage,usableBefore:result.usableMl,usableAfter:cargoUsableVolume(root),unloaded,added:probe.id,retained:original.length,frontCondition:oldCondition})
 }
 const final=restore(JSON.parse(JSON.stringify(r)),r.region,scene);assert.ok(verify(final.store!));for(const key of [carFill.root.id,vanFill.root.id]){assert.equal(final.store!.roots[key].cargoBlocked,undefined);assert.deepEqual(final.store!.roots[key].contents,rs.roots[key].contents)}
 console.log('ROTLINE_ACTUAL_CARGO_REAR '+JSON.stringify({road:a,original:b,restoredOverfull:true,repair:results,actualNoNewItemVolume:true,actualIdsPreserved:true}))
})
test('actual blocked root invariants, overflow grandfathered only against new occupied volume, no fake glove or front damage, exact healthy save shape',()=>{
 const f=cargoDamageFixture(['p','q']),{world:w,v,carFill}=f,s=w.store!,root=carFill.root;assert.equal(cargoRearDamage(-2.999),0);assert.equal(cargoRearDamage(5),0);assert.equal(cargoRearDamage(-5),16);assert.equal(root.cargoBlocked,undefined);assert.equal(cargoUsableVolume(root),root.capacityMl)
 assert.ok(validCargoBlock(root));assert.equal(validCargoBlock({...s.roots['van/glove'],cargoBlocked:10}),false);assert.equal(validCargoBlock({...root,cargoBlocked:51}),false);assert.equal(validCargoBlock({...root,cargoBlocked:1,capacityMl:1}),false)
 const before=root.contents.slice(),base=used(s,root);for(let n=0;n<6;n++)impactCargoRear(w,v,-5,true);assert.equal(root.cargoBlocked,cargoBlockLimit);assert.equal(used(s,root),base);assert.deepEqual(root.contents,before);assert.ok(verify(s));assert.match(commonFrame(w),/"cargoBlocked":50/);assert.equal(s.roots['van/trunk'].cargoBlocked,undefined)
})
