import test from 'node:test'
import assert from 'node:assert/strict'
import {roadWheelFixture} from './road-wheel-fixture.ts'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {hardwareRoot,hardwareSpeedFactor,liftedVehicle,rimDefinition,wheelHardware} from '../worldgen/wheel-hardware-state.ts'
import {hubPart,rimPart,initializeRoadHardware,initializeVanHardware,syncHardware} from '../worldgen/wheel-hardware.ts'
import {hardwareView,serviceHardware} from '../inventory/wheel-hardware-service.ts'
import {roadWheelPart,roadWheelDef,roadWheelLooks,syncRoadWheelCondition} from '../worldgen/road-wheels.ts'
import {wheelAt,wheelSlots,wheelDef,vanWheelLooks,type WheelSlot} from '../worldgen/van-wheels.ts'
import {roadWheelSize} from '../worldgen/road-prototypes.ts'
import {roadWheelPoint,roadWheelServiceView} from '../inventory/road-wheel-service.ts'
import {vanShockPoint} from '../inventory/shock-service.ts'
import {vanWheelView} from '../inventory/van-wheel-service.ts'
import {boardRoad,leaveRoad,parkRoad,driveRoad} from '../worldgen/road-control.ts'
import {boardVan} from '../worldgen/van-control.ts'
import {setTyrePressure} from '../worldgen/tyre-pressure-state.ts'
import {grant,owned,personal,refresh,ground} from '../inventory/actors.ts'
import {issue,verify,rootOf,move,mass,used} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {commonFrame} from '../inventory/public.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {view} from '../inventory/access.ts'
import {definition} from '../inventory/catalog.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize,searchable} from '../interiors/supplies.ts'
import {profileOf} from '../inventory/profiles.ts'
import type {World} from '../sim.ts'
import type {Thing} from '../inventory/model.ts'
function tools(w:World,id:string){const s=w.store!;const jack=owned(s,id,'garage_01')[0]??grant(w,id,'garage_01');const key=owned(s,id,'tools_04')[0]??grant(w,id,'tools_04');assert.equal(rootOf(s,key).owner,id);assert.equal(rootOf(s,jack).owner,id);return {jack,key}}
function take(w:World,id:string,part:Thing){const s=w.store!;assert.equal(move(s,part,personal(s,id,'hands'),1).code,'');refresh(w,id);return part}
function donor(w:World,id:string,k:string,condition=94){const s=w.store!;const p=issue(s,ground(s,w.players[id]),k);p.durability=condition;return take(w,id,p)}
function prepStrip(w:World,id:string,t:{jack:Thing,key:Thing},original=false){let a=hardwareView(w,id,original)!;assert.equal(serviceHardware(w,id,t.jack,a.options.prepare).code,'');a=hardwareView(w,id,original)!;assert.equal(a.phase,'prepared');assert.equal(serviceHardware(w,id,t.key,a.options.strip).code,'');assert.equal(hardwareView(w,id,original)!.phase,'stripped')}
function finish(w:World,id:string,key:Thing,original=false){const a=hardwareView(w,id,original)!;assert.equal(a.phase,'fitted');assert.equal(serviceHardware(w,id,key,a.options.finish).code,'')}

test('96 physical mounted hub/rim parts, compatible classes, preserved old original IDs and exact additive migration, real finite OSM spare rims',()=>{
 const {world:w,scene}=roadWheelFixture(['p','q']),s=w.store!,fleet=w.roadVehicles!,ids=new Set<string>()
 for(const [id,size] of [['van',s.van.tyre],...fleet.map(v=>[v.id,roadWheelSize(v.kind)] as const)] as const){for(const k of wheelSlots){const h=hubPart(s,id,k)!,r=rimPart(s,id,k,size)!;assert.ok(h&&r&&h.definitionId==='auto_13'&&r.definitionId===rimDefinition(size)&&h.parent===hardwareRoot(id)&&r.parent===hardwareRoot(id)&&!ids.has(h.id)&&!ids.has(r.id));ids.add(h.id);ids.add(r.id)}assert.equal(wheelHardware(s,id)?.hubMin,100)}
 assert.equal(ids.size,96);assert.equal(hardwareSpeedFactor(w),1);assert.ok(fleet.every(v=>hardwareSpeedFactor(w,v)===1));assert.ok(verify(s))
 const vf=hubPart(s,'van','fl')!,vr=rimPart(s,'van','fl',s.van.tyre)!,legacy=JSON.parse(JSON.stringify(w)) as World,st=legacy.store!,vanRoot=st.roots['van/installed'];for(const id of ids)if(id!==vf.id&&id!==vr.id)delete st.items[id]
 vanRoot.contents=vanRoot.contents.filter(id=>!ids.has(id)||id===vf.id||id===vr.id);for(const v of fleet)delete st.roots[hardwareRoot(v.id)];delete st.roadHardware;delete st.van.hardware;st.equipment.auto_13=vf.id;st.equipment.auto_17=vr.id;st.items[vf.id].durability=31;st.items[vr.id].durability=57
 const n=Object.keys(st.items).length,legacyHub=structuredClone(st.items[vf.id]),legacyRim=structuredClone(st.items[vr.id]),oldWheels=structuredClone(st.roadWheels),oldVanWheels=structuredClone(st.van.wheels),cargo=Object.fromEntries(Object.entries(st.roots).filter(([id])=>id.endsWith('/cargo')))
 const saved=restore(legacy,w.region,scene),r=saved.store!;assert.equal(Object.keys(r.items).length,n+94);assert.deepEqual(r.items[vf.id],legacyHub);assert.deepEqual(r.items[vr.id],legacyRim);assert.equal(hubPart(r,'van','fl')!.id,vf.id);assert.equal(rimPart(r,'van','fl',r.van.tyre)!.id,vr.id);assert.equal(r.equipment.auto_13,undefined);assert.equal(r.equipment.auto_17,undefined);assert.deepEqual(r.roadWheels,oldWheels);assert.deepEqual(r.van.wheels,oldVanWheels);for(const [id,root] of Object.entries(cargo))assert.deepEqual(r.roots[id],root)
 const exact=JSON.stringify(r);initializeRoadHardware(saved);initializeVanHardware(saved);assert.equal(JSON.stringify(r),exact);assert.ok(verify(r))
 const publicFrame=commonFrame(saved);assert.ok(!publicFrame.includes('"roadHardware"')&&!publicFrame.includes('"'+vf.id+'"'));assert.ok(!publicFrame.includes('/hardware-installed'))
 let stock=0,checked=0;for(const plan of scene.plans.values()){const floor=floorOf(scene,plan);if(!floor)continue;for(const f of floor.fixtures){if(!searchable(f)||s.searched[f.id]||!['garage_shelf','garage_bulk'].includes(profileOf(floor,f)))continue;const bins=materialize(w,floor,f),rows=bins.flatMap(b=>b.contents.map(k=>s.items[k])).filter(v=>v.definitionId===rimDefinition('S')||v.definitionId===rimDefinition('L'));checked++;assert.ok(rows.length<=1);stock+=rows.length;for(const b of bins)assert.ok(mass(s,b)<=b.maxLoadG&&used(s,b)<=b.capacityMl);const prior=bins.map(b=>b.contents.slice());assert.deepEqual(materialize(w,floor,f).map(b=>b.contents),prior)}}assert.ok(stock>0&&checked>0);console.log('ROTLINE_WHEEL_HARDWARE_MIGRATION '+JSON.stringify({mounted:96,added:94,oldPhysicalIds:[vf.id,vr.id],oldConditions:[31,57],finiteStock:stock,actualGarages:checked,legacyExact:true}))
})
test('actual two road bodies, real mounted jack and ground identities, stale/other/wrong classes refused, hub and rim replacements, mid-service save then complete fit',()=>{
 const {world:w,scene,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,a=f.v,b=g.v,k=f.slot,j=g.slot,ak=tools(w,'p'),bk=tools(w,'q'),oldVan=structuredClone(s.van)
 const h=hubPart(s,a.id,k)!,r=rimPart(s,a.id,k,'M')!,t=roadWheelPart(s,a,k)!;h.durability=12;r.durability=24;syncHardware(s,a.id,'M');assert.equal(hardwareSpeedFactor(w,a),12/35);assert.equal(hardwareSpeedFactor(w,b),1)
 const bHub=hubPart(s,b.id,j)!,bRim=rimPart(s,b.id,j,'L')!,bTyre=roadWheelPart(s,b,j)!;bRim.durability=20;syncHardware(s,b.id,'L');const beforeA=structuredClone(wheelHardware(s,a.id)!),beforeB=structuredClone(wheelHardware(s,b.id)!)
 const av=hardwareView(w,'p')!,bv=hardwareView(w,'q')!;assert.equal(av.slot,k);assert.equal(bv.slot,j);assert.equal(av.size,'M');assert.equal(bv.size,'L')
 assert.ok(quickOptions(w,'p',view(w,'p'),false,{vehicle:a.id,section:'hardware',slot:k}).options.find(o=>o.id==='road-hardware-prepare')?.action);assert.notEqual(serviceHardware(w,'q',bk.jack,av.options.strip).code,'')
 prepStrip(w,'p',ak);assert.equal(liftedVehicle(w,a),k);assert.equal(roadWheelPart(s,a,k),undefined);assert.equal(rimPart(s,a.id,k,'M'),undefined);assert.equal(ak.jack.parent,hardwareRoot(a.id));assert.equal(rootOf(s,t).kind,'ground');assert.equal(rootOf(s,r).kind,'ground');assert.equal(roadWheelLooks(w,a)![0],3);assert.equal(roadWheelServiceView(w,'p'),undefined);assert.notEqual(serviceHardware(w,'p',ak.jack,av.options.strip).code,'')
 Object.assign(w.players.p,f.door);assert.equal(boardRoad(w,'p',a,0,a.revision),false);const pos={x:a.x,y:a.y};driveRoad(w,'p',a,f.input,undefined,20);assert.deepEqual({x:a.x,y:a.y},pos);Object.assign(w.players.p,f.wheel)
 const lifted=restore(JSON.parse(JSON.stringify(w)),w.region,scene),ls=lifted.store!,la=lifted.roadVehicles!.find(v=>v.id===a.id)!;assert.equal(liftedVehicle(lifted,la),k);assert.equal(wheelHardware(ls,a.id)!.removed!.jack,ak.jack.id);assert.equal(rootOf(ls,ls.items[t.id]).kind,'ground');assert.equal(roadWheelPart(ls,la,k),undefined);assert.ok(verify(ls))
 prepStrip(w,'q',bk);assert.equal(roadWheelLooks(w,b)![2],3);assert.equal(bk.jack.parent,hardwareRoot(b.id));assert.equal(rootOf(s,bTyre).kind,'ground');assert.equal(rootOf(s,bRim).kind,'ground')
 const nextHub=donor(w,'p','auto_13');let av2=hardwareView(w,'p')!;assert.equal(serviceHardware(w,'p',nextHub,av2.options.hub).code,'');assert.equal(hubPart(s,a.id,k)!.id,nextHub.id);assert.equal(rootOf(s,h).kind,'ground');assert.equal(h.durability,12)
 const wrong=donor(w,'p',rimDefinition('S'));av2=hardwareView(w,'p')!;assert.match(serviceHardware(w,'p',wrong,av2.options.rim).code,/диск M/);assert.equal(rootOf(s,wrong).owner,'p');assert.equal(move(s,wrong,ground(s,w.players.p)).code,'');refresh(w,'p')
 const good=donor(w,'p',rimDefinition('M'),91);av2=hardwareView(w,'p')!;assert.equal(serviceHardware(w,'p',good,av2.options.rim).code,'');assert.equal(roadWheelLooks(w,a)![0],4);assert.equal(roadWheelPart(s,a,k),undefined);assert.equal(rimPart(s,a.id,k,'M')!.id,good.id)
 av2=hardwareView(w,'p')!;assert.match(serviceHardware(w,'p',ak.key,av2.options.hub).code,/снимите диск/);take(w,'p',t);assert.equal(serviceHardware(w,'p',t,av2.options.fit).code,'');finish(w,'p',ak.key);assert.equal(roadWheelPart(s,a,k)!.id,t.id);assert.equal(rootOf(s,ak.jack).kind,'ground');assert.equal(liftedVehicle(w,a),undefined);assert.equal(roadWheelLooks(w,a),undefined);assert.equal(hardwareSpeedFactor(w,a),1)
 const goodB=donor(w,'q',rimDefinition('L'),93);let b2=hardwareView(w,'q')!;assert.equal(serviceHardware(w,'q',goodB,b2.options.rim).code,'');assert.equal(roadWheelLooks(w,b)![2],4);take(w,'q',bTyre);b2=hardwareView(w,'q')!;assert.equal(serviceHardware(w,'q',bTyre,b2.options.fit).code,'');finish(w,'q',bk.key);assert.equal(hubPart(s,b.id,j)!.id,bHub.id);assert.equal(rimPart(s,b.id,j,'L')!.id,goodB.id);assert.equal(rootOf(s,bk.jack).kind,'ground');assert.equal(roadWheelPart(s,b,j)!.id,bTyre.id)
 for(const slot of wheelSlots){if(slot!==k){assert.equal(wheelHardware(s,a.id)!.hubs[slot],beforeA.hubs[slot]);assert.equal(wheelHardware(s,a.id)!.rims[slot],beforeA.rims[slot])}if(slot!==j){assert.equal(wheelHardware(s,b.id)!.hubs[slot],beforeB.hubs[slot]);assert.equal(wheelHardware(s,b.id)!.rims[slot],beforeB.rims[slot])}}
 assert.deepEqual(s.van,oldVan);assert.ok(verify(s));const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(saved.store!.roadHardware,s.roadHardware);assert.ok(verify(saved.store!));console.log('ROTLINE_WHEEL_HARDWARE_SERVICE '+JSON.stringify({models:[a.kind,b.kind],physicalHub:[12,94],physicalRims:[[24,91],[20,93]],nativeStages:[3,4,0],mountedJackAndMidRestart:true,physicalOriginalTyres:[t.id,bTyre.id],otherSlotsExact:true}))
})
test('original actual independent hub/rim, no bonnet bypass while lifted, compatible physical reassembly and real flat travel local rim wear',()=>{
 const {world:v,scene:vs}=vanHeadlightFixture(['x','y']),st=v.store!,k:WheelSlot='fl',t=wheelAt(st,k)!,h=hubPart(st,'van',k)!,r=rimPart(st,'van',k,st.van.tyre)!,oldRoad=structuredClone(st.roadHardware),toolsV=tools(v,'x'),actor=v.players.x
 h.durability=18;r.durability=22;syncHardware(st,'van',st.van.tyre);const before=hardwareSpeedFactor(v);Object.assign(actor,vanShockPoint(v,k));let action=hardwareView(v,'x',true)!;assert.equal(action.slot,k);const oldWheel=vanWheelView(v,'x')!;prepStrip(v,'x',toolsV,true);assert.equal(wheelAt(st,k),undefined);assert.equal(vanWheelView(v,'x'),undefined);assert.equal(vanWheelLooks(st)![0],3);assert.equal(liftedVehicle(v),k);assert.equal(boardVan(v,'x'),false)
 const donorHub=donor(v,'x','auto_13',95);action=hardwareView(v,'x',true)!;assert.equal(serviceHardware(v,'x',donorHub,action.options.hub).code,'');const donorRim=donor(v,'x',rimDefinition(st.van.tyre),92);action=hardwareView(v,'x',true)!;assert.equal(serviceHardware(v,'x',donorRim,action.options.rim).code,'');assert.equal(vanWheelLooks(st)![0],4);take(v,'x',t);action=hardwareView(v,'x',true)!;assert.equal(serviceHardware(v,'x',t,action.options.fit).code,'');finish(v,'x',toolsV.key,true);assert.equal(wheelAt(st,k)!.id,t.id);assert.equal(hardwareSpeedFactor(v),1);assert.ok(before<1);assert.deepEqual(st.roadHardware,oldRoad);assert.equal(rootOf(st,toolsV.jack).kind,'ground');assert.equal(rootOf(st,h).kind,'ground');assert.equal(rootOf(st,r).kind,'ground');assert.ok(verify(st));const save=restore(JSON.parse(JSON.stringify(v)),v.region,vs);assert.deepEqual(save.store!.van.hardware,st.van.hardware)
 const {world:w,first:f}=roadWheelFixture(['p','q']),s=w.store!,car=f.v,flat=roadWheelPart(s,car,'fl')!,rim=rimPart(s,car.id,'fl','M')!,other=rimPart(s,car.id,'fr','M')!;setTyrePressure(flat,0);syncRoadWheelCondition(s,car);Object.assign(w.players.p,f.door);assert.ok(boardRoad(w,'p',car,0,car.revision));const start={...car};for(let n=0;n<20;n++)driveRoad(w,'p',car,f.input,undefined,20);assert.ok(Math.hypot(car.x-start.x,car.y-start.y)>1);assert.ok(rim.durability<100);assert.equal(other.durability,100);parkRoad(car);assert.ok(leaveRoad(w,'p'));assert.ok(verify(s));console.log('ROTLINE_WHEEL_HARDWARE_ORIGINAL '+JSON.stringify({hub:[18,95],rim:[22,92],samePhysicalTyre:t.id,flatTravel:Math.hypot(car.x-start.x,car.y-start.y),rimAfter:rim.durability,otherRim:100,restart:true}))
})
