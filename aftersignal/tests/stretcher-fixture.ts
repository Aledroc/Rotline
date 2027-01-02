import assert from 'node:assert/strict'
import {naturalFleet,probeDirection,distance} from './road-density-fixture.ts'
import {doorAt} from './road-door-fixture.ts'
import {spawnHero,clear,visible,interaction} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,owned,refresh} from '../inventory/actors.ts'
import {verify,touch} from '../inventory/ledger.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadCargoKey,roadCargoPoint} from '../inventory/road-cargo.ts'
import {roadBounds,hullOverlap} from '../worldgen/road-vehicle-state.ts'
import {carObstruction,traversable,type Position} from '../worldgen/scene.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {roadElectricalPart,roadStartupReason} from '../worldgen/road-electrical.ts'
import {realWeather} from './vehicle-grip-fixture.ts'
import {wound} from '../survival/trauma.ts'
import {collapse} from '../survival/lifecycle.ts'
import {freeHands} from '../survival/model.ts'
/** Native prior save at an actual road ambulance, real closed cargo rear,
 * one actually collapsed actor/locked root and physical finite helper kit. */
export function stretcherFixture(ids:readonly [string,string,string]){
 const {world:w,scene}=naturalFleet(),v=w.roadVehicles!.find(a=>a.kind==='ambulance')!,s=w.store!;assert.ok(v);w.mobs=[];delete w.settlement.day;w.t=realWeather(w,false)
 for(const [i,id] of ids.entries()){const p=w.players[id]=spawnHero(w,i===1?'medic':'mechanic',i);p.profile.look.topColor=[7,0,3][i];readyActor(w,id)}
 const [patient,helper,driver]=ids,p=w.players[patient],h=w.players[helper],d=w.players[driver];v.condition=100;v.fuelMl=12000;delete v.locked
 for(const name of ['battery','starter','belt','plugs','pump','airFilter'] as const){const part=roadElectricalPart(s,v,name)!;part.durability=100;if(name==='battery')part.charge=80;touch(s,part)}
 const old={...v},bounds=roadBounds(v),steps=[0,1.5,-1.5,3,-3,4.5,-4.5,6,-6],directions=[v.yaw,v.yaw+Math.PI]
 let route:ReturnType<typeof probeDirection>,start:Position[]|undefined,side=1
 find:for(const delta of steps)for(const yaw of directions){
  const q={...old,x:old.x+delta*Math.cos(old.yaw),y:old.y+delta*Math.sin(old.yaw),yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw))}
  if(carObstruction(scene,q,{x:Math.cos(q.yaw),y:Math.sin(q.yaw)},bounds.halfLength,bounds.halfWidth)||hullOverlap(q,bounds,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(a=>a!==v&&hullOverlap(q,bounds,a,roadBounds(a))))continue
  Object.assign(v,q);Object.assign(p,doorAt(v,-bounds.halfLength-.64,0));Object.assign(d,roadDoorPoint(v,0))
  for(const sign of [-1,1]){Object.assign(h,doorAt(v,-bounds.halfLength-.64,sign*.91));if(!clear(w,p)||!clear(w,h)||!clear(w,d)||!visible(w,h,p,false)||!roadCargoPoint(w,helper,v)||!traversable(scene,w,p,doorAt(v,-1.60,0),'walk')||!interaction(w,driver)?.label.startsWith('Сесть за руль'))continue
   route=probeDirection(w,scene,v,v,true);if(!route||route.x*Math.cos(v.yaw)+route.y*Math.sin(v.yaw)<=0)continue
   assert.ok(distance(p,h)>.7);side=sign;start=ids.map(id=>({...w.players[id],track:undefined}));break find
  }
 }
 assert.ok(start&&route,'actual native ambulance rear approaches and real forward driving route');assert.ok(!roadStartupReason(w,v))
 const kit=owned(s,helper,'clinic_07').find(v=>v.durability>0)??grant(w,helper,'clinic_07');assert.equal(freeHands(h),2);assert.ok(owned(s,helper).some(x=>x.id===kit.id))
 // Real original wound/collapse, isolated prior save only. No synthetic
 // body/root, no arbitrary longer rescue time or runtime injury injection.
 wound(w,patient,1,100,'bruise',1);assert.equal(p.hp,0);collapse(w,patient);assert.ok(p.vital.down&&!p.vital.syndrome)
 const root=s.roots[p.vital.down.root],body=w.dead.find(b=>b.down===patient)!;assert.ok(body&&root.unavailable&&verify(s));refresh(w,helper)
 return {world:w,scene,v,ids,route,start,side,kit,root,body,cargo:roadCargoKey(v),deadline:p.vital.down.until}
}
