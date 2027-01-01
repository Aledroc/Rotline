import assert from 'node:assert/strict'
import test from 'node:test'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {initializeVanHeadlights,vanHeadlightPart,vanHeadlightRead,vanHeadlightPublic,validVanHeadlights,advanceVanHeadlights,damageVanHeadlight} from '../worldgen/van-headlights.ts'
import {roadLampDrain} from '../worldgen/road-headlights.ts'
import {vanHeadlightSwitchReach,toggleVanHeadlights,reachableVanHeadlight,vanHeadlightServiceView,serviceVanHeadlight} from '../inventory/van-headlight-service.ts'
import {vanStatus} from '../worldgen/van-resources.ts'
import {advanceVanElectrical,batteryPart} from '../worldgen/van-electrical.ts'
import {boardVan,leaveVan} from '../worldgen/van-control.ts'
import {seatRevision} from '../worldgen/van-seats.ts'
import {lockGeneration} from '../inventory/van-lock.ts'
import {verify,rootOf,move} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {grant,owned,refresh,ground,personal} from '../inventory/actors.ts'
import {view} from '../inventory/access.ts'
import {garage} from '../inventory/service.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {roomOptions,useRoom,exactIntentOf,workRoom} from '../interiors/actions.ts'
import {vehicleWorkshopView} from '../inventory/van-workshop-view.ts'
import {tickHour} from '../inventory/catalog.ts'
import {startSwing,advanceSwing} from '../combat/melee.ts'
import type {World} from '../sim.ts'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)
function room(w:World,id:string,op:string){const o=roomOptions(w,id).find(x=>x.op===op)!;assert.ok(o&&!o.reason,o?.reason);assert.ok(useRoom(w,id,exactIntentOf(o)));const p=w.players[id];if(p.job){w.t=p.job.until;workRoom(w,id,false);assert.ok(!p.job)}}
test('legacy optional exact original lamp ID condition preserved, only missing installed parts added, dark by default and no road or charge changes',()=>{
 const {world:w,scene}=vanHeadlightFixture(['p','q']),s=w.store!,l=vanHeadlightPart(s,'left')!,r=vanHeadlightPart(s,'right')!,charge=batteryPart(w)!.charge;assert.ok(l&&r&&l.id!==r.id&&validVanHeadlights(s));assert.equal(s.equipment.auto_19,l.id);assert.equal(vanHeadlightPublic(w),undefined)
 const old=JSON.parse(JSON.stringify(w));delete old.store.van.headlights;old.store.items[l.id].durability=64;delete old.store.items[r.id];old.store.roots['van/installed'].contents=old.store.roots['van/installed'].contents.filter((id:string)=>id!==r.id)
 const count=Object.keys(old.store.items).length,legacyLeft=structuredClone(old.store.items[l.id]),road=structuredClone(old.store.roadHeadlights)
 const restored=restore(old,w.region,scene),rs=restored.store!;assert.equal(vanHeadlightPart(rs,'left')!.id,l.id);assert.deepEqual(rs.items[l.id],legacyLeft);assert.equal(vanHeadlightPart(rs,'right')!.durability,100);assert.equal(Object.keys(rs.items).length,count+1);assert.deepEqual(rs.roadHeadlights,road);assert.equal(batteryPart(restored)!.charge,charge);assert.equal(vanHeadlightRead(restored).lit,0)
 const snapshot=JSON.stringify(rs);initializeVanHeadlights(restored);assert.equal(JSON.stringify(rs),snapshot);assert.ok(verify(rs));const wrong=structuredClone(rs);wrong.van.headlights!.right=wrong.van.headlights!.left;assert.ok(!validVanHeadlights(wrong))
 const absent=JSON.parse(JSON.stringify(w));delete absent.store.van.headlights;delete absent.store.equipment.auto_19;for(const id of [l.id,r.id])delete absent.store.items[id];absent.store.roots['van/installed'].contents=absent.store.roots['van/installed'].contents.filter((id:string)=>id!==l.id&&id!==r.id)
 const n=Object.keys(absent.store.items).length,fresh=restore(absent,w.region,scene);assert.equal(Object.keys(fresh.store!.items).length,n+2);assert.ok(verify(fresh.store!));assert.equal(fresh.store!.van.headlights!.on,false)
})
test('actual driver switch, GDD parked load, independent hit/repair, off recovery at real handle and exact restart',()=>{
 const {world:w,scene,handle,left,right}=vanHeadlightFixture(['p','q']),s=w.store!,p=w.players.p,q=w.players.q,oldL=vanHeadlightPart(s,'left')!,oldR=vanHeadlightPart(s,'right')!,b=batteryPart(w)!,road=structuredClone(s.roadHeadlights)
 close(roadLampDrain*2*(tickHour/4/20),4);assert.ok(boardVan(w,'p'));assert.ok(!vanHeadlightSwitchReach(w,'q'));assert.ok(!toggleVanHeadlights(w,'q',seatRevision(w),lockGeneration(w),0,true));room(w,'p','van-lights-switch');assert.equal(vanHeadlightRead(w).lit,3)
 const charge=b.charge;advanceVanElectrical(w);advanceVanHeadlights(w);assert.ok(b.charge>charge);assert.ok(leaveVan(w,'p'));const parked=b.charge;for(let i=0;i<5;i++)advanceVanHeadlights(w);close(b.charge,parked-10*roadLampDrain)
 Object.assign(p,left);assert.equal(reachableVanHeadlight(w,'p')!.side,'left');if(!owned(s,'p','tools_02').length)grant(w,'p','tools_02');const donor=grant(w,'p','auto_19');donor.durability=94;refresh(w,'p');const stale=vanHeadlightServiceView(w,'p')!.option
 const bat=grant(w,'p','melee_01');if(bat.parent!==personal(s,'p','hands').id)assert.equal(move(s,bat,personal(s,'p','hands')).code,'');refresh(w,'p');const target=reachableVanHeadlight(w,'p')!.point;assert.ok(startSwing(w,'p',bat,{x:target.x-p.x,y:target.y-p.y}));w.t+=p.swing!.windup;advanceSwing(w,'p');assert.ok(oldL.durability>0&&oldL.durability<65);delete p.swing;p.cool=0;assert.equal(move(s,bat,ground(s,p)).code,'');refresh(w,'p')
 room(w,'p','van-lamp-smash');assert.equal(oldL.durability,0);assert.equal(oldR.durability,100);assert.equal(vanHeadlightRead(w).lit,2);const one=b.charge;advanceVanHeadlights(w);close(b.charge,one-roadLampDrain)
 assert.equal(quickOptions(w,'p',view(w,'p'),true).options.find(r=>r.id==='van-lamp-replace')!.reason,'Выключите фары');assert.notEqual(serviceVanHeadlight(w,'p',donor,stale),'');assert.match(garage(w,'p',donor)!,/фаре/)
 Object.assign(p,handle);assert.ok(vanHeadlightSwitchReach(w,'p'));b.charge=0;assert.equal(vanHeadlightRead(w).lit,0);room(w,'p','van-lights-switch');assert.ok(!vanHeadlightSwitchReach(w,'p'));assert.ok(!vanHeadlightRead(w).on)
 Object.assign(p,left);assert.equal(serviceVanHeadlight(w,'p',donor,stale),'STALE_CONTAINER');assert.equal(serviceVanHeadlight(w,'p',donor,vanHeadlightServiceView(w,'p')!.option),'');assert.equal(s.equipment.auto_19,donor.id);assert.equal(rootOf(s,oldL).kind,'ground');assert.equal(vanHeadlightRead(w).left,94)
 Object.assign(p,right);assert.equal(reachableVanHeadlight(w,'p')!.side,'right');assert.ok(damageVanHeadlight(w,'right',100));const other=grant(w,'p','auto_19');other.durability=91;refresh(w,'p');assert.equal(serviceVanHeadlight(w,'p',other,vanHeadlightServiceView(w,'p')!.option),'');assert.equal(rootOf(s,oldR).kind,'ground');assert.equal(vanHeadlightRead(w).right,91);assert.equal(b.charge,0)
 const workshop=vehicleWorkshopView(w,'p')!;assert.ok(workshop.rows.some(r=>r.key==='lamp-left'&&r.value===94)&&workshop.rows.some(r=>r.key==='lamp-right'&&r.value===91));assert.ok(!workshop.rows.some(r=>r.key==='auto_19'));assert.ok(!view(w,'q').vanHeadlight);assert.deepEqual(s.roadHeadlights,road)
 Object.assign(p,handle);b.charge=50;assert.ok(boardVan(w,'p'));room(w,'p','van-lights-switch');assert.ok(leaveVan(w,'p'));assert.equal(vanStatus(w)?.headlights?.lit,3);const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(saved.store!.van.headlights,s.van.headlights);assert.deepEqual(vanHeadlightRead(saved),vanHeadlightRead(w));assert.equal(batteryPart(saved)!.charge,b.charge);assert.ok(verify(saved.store!))
 console.log('Original geographic van: independent physical left/right donor 94/91; both/one/off and real parked charge, legacy exact prior ID, restart exact.')
})
