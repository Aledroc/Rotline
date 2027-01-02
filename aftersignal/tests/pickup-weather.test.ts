import test from 'node:test'
import assert from 'node:assert/strict'
import {pickupWeatherFixture,naturalPickupWeather} from './pickup-weather-fixture.ts'
import {exposedPickupBed,advancePickupCargoWeather} from '../inventory/pickup-weather.ts'
import {mappedPickupCargo} from '../inventory/cargo-volume.ts'
import {mass,move,pour,issue,verify,limits} from '../inventory/ledger.ts'
import {personal} from '../inventory/actors.ts'
import {search,view} from '../inventory/access.ts'
import {ref} from '../inventory/commands.ts'
import {restore} from '../persistence.ts'
import {conditions} from '../survival/conditions.ts'
import {exposureRate} from '../survival/weather.ts'
import {inShape} from '../worldgen/shape.ts'
import {onMap} from '../worldgen/scene.ts'
import {roadPrototype} from '../worldgen/road-prototypes.ts'
import {tick,type Input} from '../sim.ts'
const idle:Input={x:0,y:0,run:false,slow:false}
const close=(v:number,expected:number)=>assert.ok(Math.abs(v-expected)<1e-8,`${v} != ${expected}`)
test('Actual natural rain wets direct exposed pickup stock independent of search, native protected nested/enclosed unchanged, same stock and true private revision',()=>{
 const f=pickupWeatherFixture(['owner','peer']),{world:w,scene,v,key,root,closedRoot,coat,coat2,bag,nested,towel,protectedCoat,owner,peer,can,other,deposit}=f,s=w.store!,priorRev=root.rev,start=w.t,input=new Map([[owner,idle],[peer,idle]])
 assert.ok(mappedPickupCargo(root));assert.equal(mappedPickupCargo(closedRoot),false);assert.equal(root.open,false);assert.equal(closedRoot.open,false)
 const sample=[coat,coat2,bag,towel],initial=sample.map(a=>a.rev);let expected=0
 for(let n=1;n<=220;n++){tick(w,input);if(n===120||n===220)expected+=exposureRate(conditions(w).rain,false)*100/3000}
 assert.equal(w.t,start+220);assert.ok(expected>0&&root.rev>priorRev);for(const [i,a] of sample.entries()){close(a.wet,expected);assert.ok(a.rev>initial[i])}
 assert.equal(nested.wet,0);assert.equal(protectedCoat.wet,0);assert.equal(can.wet,0);assert.equal(root.open,false);assert.equal(closedRoot.open,false);assert.deepEqual(root.contents,f.originalContents);assert.ok(mass(s,root)>root.maxLoadG);assert.equal(limits(s,root),'TOO_HEAVY');assert.ok(verify(s));const firstMass=mass(s,root)
 // Same-time call cannot add a second sample, and no global/raw public
 // item is required for the authorized private read.
 advancePickupCargoWeather(w);close(coat.wet,expected)
 assert.equal(search(w,owner,{v:1,type:'Search',commandId:'physical-open-bed',inputSeq:1,from:ref(root),option:'0'}),'')
 assert.equal(root.open,true);const rv=view(w,owner),pv=view(w,peer);assert.equal(rv.items.find(a=>a.id===coat.id)?.wet,coat.wet);assert.equal(rv.sizes[key].massG,firstMass);assert.ok(!pv.roots.some(b=>b.id===key)&&!pv.items.some(a=>a.id===coat.id))
 for(let i=0;i<100;i++)tick(w,input);expected+=exposureRate(conditions(w).rain,false)*100/3000;close(coat.wet,expected);assert.equal(nested.wet,0);assert.equal(protectedCoat.wet,0);assert.deepEqual(root.contents,f.originalContents)
 const total=mass(s,root),raw=JSON.parse(JSON.stringify(w)),restored=restore(raw,w.region,scene),rs=restored.store!,rr=rs.roots[key]
 assert.equal(rs.items[coat.id].wet,coat.wet);assert.equal(mass(rs,rr),total);assert.deepEqual(rr.contents,f.originalContents);assert.equal(rr.legacyCargo,undefined);assert.ok(verify(rs));assert.ok(total>root.maxLoadG)
 const oldMarker=structuredClone(restored);oldMarker.store!.roots[key].legacyCargo=true;assert.ok(verify(oldMarker.store!));const clearMarker=restore(oldMarker,w.region,scene);assert.equal(clearMarker.store!.roots[key].legacyCargo,undefined);assert.equal(mass(clearMarker.store!,clearMarker.store!.roots[key]),total);
 const detached=structuredClone(restored),det=detached.store!,actual=det.roots[key],fakeId='road/pickup/99/cargo';det.roots[fakeId]={...actual,id:fakeId,contents:[...actual.contents]};actual.contents=[];for(const id of det.roots[fakeId].contents)det.items[id].parent=fakeId;assert.ok(verify(det),'pure ledger has no vehicle roster, world restore must check it');assert.throws(()=>restore(detached,w.region,scene),/Повреждён прежний груз/);
 const bad=structuredClone(restored);issue(bad.store!,bad.store!.roots[key],'salvage_11');assert.throws(()=>verify(bad.store!),/Нарушена вместимость/)
 const before=JSON.stringify(s);assert.equal(move(s,deposit,root).code,'TOO_HEAVY');assert.equal(move(s,deposit,bag).code,'TOO_HEAVY');assert.equal(JSON.stringify(s),before)
 // One outward ml preserves the still overloaded existing source; reverse
 // is a strict deposit and cannot use the derived wet-only allowance.
 assert.equal(pour(s,can,other,1),'');assert.ok(mass(s,root)>root.maxLoadG);const beforePour=JSON.stringify(s);assert.equal(pour(s,other,can,1),'TOO_HEAVY');assert.equal(JSON.stringify(s),beforePour);assert.ok(verify(s))
 const hands=personal(s,owner,'hands'),wet=coat.wet;assert.equal(move(s,coat,hands).code,'');assert.equal(coat.parent,hands.id);assert.equal(coat.wet,wet);assert.equal(limits(s,root),'');assert.equal(move(s,deposit,root).code,'');assert.ok(verify(s));assert.equal(nested.parent,bag.id);assert.deepEqual(root.contents,[...f.originalContents.filter(id=>id!==coat.id),deposit.id]);assert.equal(root.legacyCargo,undefined)
 // Separate actual naturally dry saved scene; first consecutive100-tick
 // interval dries only the remaining actually exposed items, no offline gap.
 const dry=restore(raw,w.region,scene),ds=dry.store!,dcoat=ds.items[coat2.id],dryBefore=dcoat.wet;dry.t=naturalPickupWeather(dry,false,w.t+1000);for(const id of [owner,peer])dry.players[id].online=true
 for(let i=0;i<120;i++)tick(dry,input);close(dcoat.wet,Math.max(0,dryBefore-2*100/3000));assert.equal(ds.items[nested.id].wet,0);assert.equal(ds.items[protectedCoat.id].wet,0);assert.ok(verify(ds))
 console.log('ROTLINE_ACTUAL_PICKUP_WET '+JSON.stringify({vehicle:v.id,protectedVehicle:f.closed.id,actualNaturalRain:conditions(w).rain,initialDryG:f.dryMass,firstWetG:firstMass,wetG:total,wetPct:wet,protectedNested:0,protectedClosed:0,realSameIds:true,searchIndependent:true,private:true,overloadPersisted:true,strictDirectNestedDeposit:true,strictPour:true,oldDryMarkerClears:true,detachedWetRootRejected:true,actualOutwardCoat:coat.id,fitAndDeposit:true,dryAt:dry.t,dryBefore,dryAfter:dcoat.wet,restart:true}))
})
test('Actual indexed roof and road-deck exclusions, no new weather while unknown/frozen or across a simulation gap',()=>{
 const f=pickupWeatherFixture(['owner','peer']),{world:w,scene,v,coat}=f
 const spec=roadPrototype('pickup'),shift=(spec.cargo.bedEnd!-spec.bounds.halfLength)/2
 const pose=(p:{x:number,y:number})=>({...v,x:p.x-Math.cos(v.yaw)*shift,y:p.y-Math.sin(v.yaw)*shift})
 const a=scene.map.plans.filter(p=>p.level>=0).map(p=>({p,q:{x:(p.bounds.left+p.bounds.right)/2,y:(p.bounds.bottom+p.bounds.top)/2}})).find(({p,q})=>inShape(q,p.shape)&&onMap(scene,q,2))
 assert.ok(a,'actual authored overhead building shape');assert.equal(exposedPickupBed(scene,pose(a.q)),false)
 const bridge=scene.map.roads.filter(r=>r.bridge||r.level>0).map(r=>({r,q:{x:(r.a.x+r.b.x)/2,y:(r.a.y+r.b.y)/2}})).find(({q})=>onMap(scene,q,2))
 assert.ok(bridge,'actual indexed bridge/deck geometry');assert.equal(exposedPickupBed(scene,pose(bridge.q)),false)
 assert.equal(exposedPickupBed(scene,{...v,level:1}),false);assert.equal(exposedPickupBed(scene,{...v,x:scene.map.header.bounds.left-.01}),false)
 assert.ok(exposedPickupBed(scene,v));advancePickupCargoWeather(w);w.t+=500;advancePickupCargoWeather(w);assert.equal(coat.wet,0)
 // Explicit controlled climate guard on the exact genuine mapped fixture,
 // not a claim of naturally observed snow in the Chromium rain scenario.
 w.settlement.day={tempC:-2,rain:.8};for(let i=0;i<5;i++){w.t+=20;advancePickupCargoWeather(w)}assert.equal(coat.wet,0)
 console.log('ROTLINE_PICKUP_WEATHER_GUARDS '+JSON.stringify({actualRoof:a.p.id,actualDeck:bridge.r.id,hypotheticalGeometryChecksOnly:true,openBed:true,unknownGuard:true,coldControlledGuard:true,noGapCatchup:true}))
})
