import test from 'node:test'
import assert from 'node:assert/strict'
import {roadRearGlassFixture} from './road-rear-glass-fixture.ts'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {roadMuffler,vanMuffler,mufflerDef,mufflerDefs,mufflerKey,initializeRoadMufflers,initializeVanMuffler,exhaustFactor,emitRunningVehicleMotor,roadExhaustFactor,vanExhaustFactor,motorCueAction,impactRoadExhaust} from '../worldgen/vehicle-exhaust.ts'
import {roadMufflerServiceView,vanMufflerServiceView,serviceMuffler,roadMufflerReach,vanMufflerReach,exhaustServicePoint} from '../inventory/muffler-service.ts'
import {roadDoorPoint,boardRoad,leaveRoad} from '../worldgen/road-control.ts'
import {roadBounds} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {grant,owned,personal,refresh,ground} from '../inventory/actors.ts'
import {verify,rootOf,issue,move,mass,used} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {clear,tick,type Mob} from '../sim.ts'
import {hear,audible} from '../sound/propagation.ts'
import {engineSamples} from '../sound/scene-sfx.ts'
import {populate} from '../infected/origin.ts'
import {definition} from '../inventory/catalog.ts'
import {commonFrame} from '../inventory/public.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize,searchable} from '../interiors/supplies.ts'
import {profileOf} from '../inventory/profiles.ts'
test('12 actual mounted class-compatible mufflers, exact original optional legacy ID/condition, additive idempotent and existing finite garage stock',()=>{
 const {world:w,scene}=roadRearGlassFixture(['p','q'],'hatchback'),s=w.store!,fleet=w.roadVehicles!,ids=new Set<string>()
 for(const v of fleet){const m=roadMuffler(s,v)!;assert.ok(m&&m.definitionId===mufflerDef(v.kind)&&m.parent===mufflerKey(v.id)&&!ids.has(m.id));ids.add(m.id);assert.equal(m.durability,100)}
 const vm=vanMuffler(s)!;assert.equal(vm.definitionId,'auto_10');assert.ok(!ids.has(vm.id));assert.equal(ids.size+1,12)
 const old=JSON.parse(JSON.stringify(w));for(const id of ids)delete old.store.items[id];for(const v of fleet)delete old.store.roots[mufflerKey(v.id)];delete old.store.roadMufflers;delete old.store.van.exhaustGeneration;old.store.items[vm.id].durability=64;const n=Object.keys(old.store.items).length,legacy=structuredClone(old.store.items[vm.id]),prior=structuredClone(old.store.roadHeadlights)
 const r=restore(old,w.region,scene),rs=r.store!;assert.equal(Object.keys(rs.items).length,n+11);assert.deepEqual(rs.items[vm.id],legacy);assert.equal(vanMuffler(rs)!.id,vm.id);assert.deepEqual(rs.roadHeadlights,prior);const exact=JSON.stringify(rs);initializeRoadMufflers(r);initializeVanMuffler(r);assert.equal(JSON.stringify(rs),exact);assert.ok(verify(rs))
 let found=0,checked=0;for(const plan of scene.plans.values()){const floor=floorOf(scene,plan);if(!floor)continue;for(const f of floor.fixtures){if(!searchable(f)||s.searched[f.id]||!['garage_shelf','garage_bulk'].includes(profileOf(floor,f)))continue;const bins=materialize(w,floor,f),rows=bins.flatMap(b=>b.contents.map(k=>s.items[k])).filter(v=>v.definitionId===mufflerDefs[0]||v.definitionId===mufflerDefs[2]);checked++;assert.ok(rows.length<=1);found+=rows.length;for(const b of bins){assert.ok(mass(s,b)<=b.maxLoadG&&used(s,b)<=b.capacityMl)}const prior=bins.map(b=>b.contents.slice());assert.deepEqual(materialize(w,floor,f).map(b=>b.contents),prior)}}assert.ok(found>0&&checked>0);console.log('Real finite new S/L exhaust stock',found,'/',checked,'actual OSM garage fixtures, old searched preserved.')
})
test('actual two road drivers emit at stable sparse phases, physical broken muffler hears beyond intact and actual infected memory; no duplicate public packet, healthy native audio exact',()=>{
 const {world:w,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v
 roadMuffler(s,a)!.durability=0;assert.equal(roadExhaustFactor(w,a),1.8);assert.equal(roadExhaustFactor(w,b),1);assert.equal(exhaustFactor(65),1);assert.equal(exhaustFactor(0),1.8)
 Object.assign(w.players.p,roadDoorPoint(a,0));Object.assign(w.players.q,roadDoorPoint(b,0));assert.ok(boardRoad(w,'p',a,0,a.revision));assert.ok(boardRoad(w,'q',b,0,b.revision))
 w.events=[];let n=0,one=0,two=0;for(let i=0;i<168;i++){const old=w.events.length;w.t=i;emitRunningVehicleMotor(w);const now=w.events.length-old;assert.ok(now<=1);n+=now;if(now){const e=w.events.at(-1)!;assert.equal(e.action,motorCueAction);if(e.radius===18)one++;else{assert.ok(Math.abs(e.radius!-32.4)<1e-8);two++}}}assert.equal(n,4);assert.equal(one,2);assert.equal(two,2);assert.deepEqual(audible(w,'p'),[])
 const loud=w.events.find(e=>e.radius!>30)!;const target=Array.from({length:48},(_,i)=>({x:loud.x+25*Math.cos(i*Math.PI/24),y:loud.y+25*Math.sin(i*Math.PI/24),level:0})).find(p=>clear(w,p)&&!!hear(w,loud,p,true)&&!hear(w,{...loud,radius:18},p,true));assert.ok(target,'actual open geographic 25m audible broken, not healthy')
 const z:Mob={...target,hp:100,cool:0,form:'ordinary'};populate(w,z,'resident');z.sight={yaw:0,progress:{}};w.mobs=[z];w.events=[];const phase=(w.roadVehicles!.indexOf(a)+1)*6;w.t=84+phase-1;tick(w,new Map());assert.ok(w.events.some(e=>e.action===motorCueAction&&e.radius!>30));assert.ok(z.heard&&z.heard.seq>0,'actual infected hears internal engine pulse');assert.ok(!audible(w,'p').some(e=>e.action===motorCueAction));assert.ok(leaveRoad(w,'p'));assert.ok(leaveRoad(w,'q'));w.events=[];for(let i=0;i<168;i++){w.t=i;emitRunningVehicleMotor(w)}assert.equal(w.events.length,0)
 const healthy=engineSamples(24000),rough=engineSamples(24000,true);const prior=new Float32Array(36000),noise=new Float32Array(prior.length);let seed=74345,low=0,mid=0;for(let i=0;i<noise.length;i++){seed=Math.imul(seed,1664525)+1013904223>>>0;noise[i]=seed/2147483648-1}for(let pass=0;pass<2;pass++)for(let i=0;i<prior.length;i++){const t=i/prior.length*2*Math.PI,n=noise[i];low+=.015*(n-low);mid+=.075*(n-mid);if(pass)prior[i]=.21*Math.sin(t*72+.26*Math.sin(t*3))+.11*Math.sin(t*144)+.05*Math.sin(t*216+.7)+.035*Math.sin(t*183)+.29*(mid-low)+.14*low}assert.deepEqual(healthy,prior);assert.ok(healthy.every(Number.isFinite)&&rough.every(Number.isFinite));const energy=(x:Float32Array)=>x.slice(1).reduce((sum,n,i)=>sum+Math.abs(n-x[i]),0);assert.ok(energy(rough)>energy(healthy)*1.12);assert.ok(rough.reduce((m,x)=>Math.max(m,Math.abs(x)),0)<.95);assert.ok(Math.abs(rough[0]-rough.at(-1)!)<.1);console.log('Real infected audible exhaust at25m: healthy18 vs destroyed32.4; 4 internal cues/168ticks for2 actual drivers; zero duplicated public cue.')
})
test('actual rear exterior class-compatible physical donor, wrong class/stale/hot rejection, existing original exact M and independent restart',()=>{
 const {world:w,scene,a,b,first,second}=roadRearGlassFixture(['p','q'],'hatchback'),s=w.store!,p=w.players.p,q=w.players.q,oldA=roadMuffler(s,a)!,oldB=roadMuffler(s,b)!,van=structuredClone(s.van);oldA.durability=0;oldB.durability=20
 assert.ok(roadMufflerReach(w,'p',a)&&roadMufflerReach(w,'q',b));const av=roadMufflerServiceView(w,'p')!,bv=roadMufflerServiceView(w,'q')!;assert.equal(av.definitionId,'auto_28');assert.equal(bv.definitionId,'auto_29')
 if(!owned(s,'p','tools_04').length)grant(w,'p','tools_04');if(!owned(s,'q','tools_04').length)grant(w,'q','tools_04')
 const wrong=issue(s,personal(s,'p','hands'),'auto_10');refresh(w,'p');assert.notEqual(serviceMuffler(w,'p',wrong,av.option),'');assert.equal(move(s,wrong,ground(s,p)).code,'')
 const donor=issue(s,personal(s,'p','hands'),'auto_28'),large=issue(s,personal(s,'q','hands'),'auto_29');donor.durability=94;large.durability=91;refresh(w,'p');refresh(w,'q')
 assert.ok(quickOptions(w,'p',view(w,'p'),false).options.find(r=>r.id==='road-muffler')?.action);assert.notEqual(serviceMuffler(w,'q',large,av.option),'')
 s.roadCooling![a.id].temp=99;assert.match(serviceMuffler(w,'p',donor,av.option),/горячий/);s.roadCooling![a.id].temp=20;assert.equal(serviceMuffler(w,'p',donor,av.option),'');assert.equal(rootOf(s,oldA).kind,'ground');assert.equal(roadMuffler(s,a)!.id,donor.id);assert.equal(serviceMuffler(w,'p',donor,av.option),'STALE_CONTAINER');assert.equal(roadExhaustFactor(w,a),1)
 assert.equal(serviceMuffler(w,'q',large,bv.option),'');assert.equal(rootOf(s,oldB).kind,'ground');assert.equal(roadMuffler(s,b)!.id,large.id);assert.equal(roadExhaustFactor(w,b),1);assert.deepEqual(s.van,van)
 const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.deepEqual(r.store!.roadMufflers,s.roadMufflers);assert.ok(verify(r.store!));const ra=r.roadVehicles!.find(x=>x.id===a.id)!,part=roadMuffler(r.store!,ra)!;impactRoadExhaust(r,ra,-4,false);assert.equal(part.durability,94);impactRoadExhaust(r,ra,-4,true);assert.equal(part.durability,78);assert.equal(roadMuffler(r.store!,r.roadVehicles!.find(x=>x.id===b.id)!)!.durability,91)
 const {world:v,scene:vs}=vanHeadlightFixture(['x','y']),st=v.store!,hero=v.players.x,original=vanMuffler(st)!;original.durability=0;const rear=exhaustServicePoint(v.sites[1],vanPhysics.halfLength);assert.ok(clear(v,rear));Object.assign(hero,rear);assert.ok(vanMufflerReach(v,'x'));if(!owned(st,'x','tools_04').length)grant(v,'x','tools_04');const replacement=issue(st,personal(st,'x','hands'),'auto_10');replacement.durability=93;refresh(v,'x');assert.equal(vanExhaustFactor(v),1.8);assert.ok(quickOptions(v,'x',view(v,'x'),false).options.find(o=>o.id==='van-muffler')?.action)
 assert.equal(serviceMuffler(v,'x',replacement,vanMufflerServiceView(v,'x')!.option),'');assert.equal(rootOf(st,original).kind,'ground');assert.equal(st.equipment.auto_10,replacement.id);assert.equal(vanExhaustFactor(v),1);const resumed=restore(JSON.parse(JSON.stringify(v)),v.region,vs);assert.equal(resumed.store!.equipment.auto_10,replacement.id);assert.ok(verify(resumed.store!));console.log('True S94/L91/M93 physical replacement, old mounted IDs grounded and exact restart.')
})
