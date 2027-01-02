import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceBodyMud,bodyMudBand,validBodyMud,mudLimit,type BodyMudStore} from '../worldgen/vehicle-mud.ts'
import {bodyMudFixture} from './body-mud-fixture.ts'
import {action,interaction,tick,type Input} from '../sim.ts'
import {distance} from './road-density-fixture.ts'
import {commonFrame,commonState} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {verify} from '../inventory/ledger.ts'
const warm={tempC:15,snow:false},mud={terrain:'earth',wet:true} as const,paved={terrain:'paved',wet:true} as const,zero={x:0,y:0,run:false,slow:false,quiet:false}
test('finite cosmetic band only from wet accepted soft travel; no motion/snow/ice/deck/dry gain, modest real paved wash',()=>{
 const s:BodyMudStore={};assert.equal(bodyMudBand(s.bodyMud),undefined)
 for(const [d,t,e,g] of [[0,mud,warm,true],[NaN,mud,warm,true],[4,{terrain:'earth',wet:false},warm,true],[4,mud,{tempC:-2,snow:true},true],[4,mud,{tempC:5,snow:true},true],[4,{terrain:'ice',wet:true},warm,true],[4,mud,warm,false]] as const)advanceBodyMud(s,d,t,e,g)
 assert.deepEqual(s,{})
 advanceBodyMud(s,.9,mud,warm,true);assert.equal(bodyMudBand(s.bodyMud),undefined)
 advanceBodyMud(s,.2,mud,warm,true);assert.equal(bodyMudBand(s.bodyMud),1)
 advanceBodyMud(s,3.2,{terrain:'gravel',wet:true},warm,true);assert.equal(bodyMudBand(s.bodyMud),2)
 advanceBodyMud(s,30,mud,warm,true);assert.equal(s.bodyMud,mudLimit)
 advanceBodyMud(s,0,paved,warm,true);assert.equal(s.bodyMud,8)
 advanceBodyMud(s,10,paved,warm,true);assert.equal(s.bodyMud,6.2);assert.equal(bodyMudBand(s.bodyMud),2)
 advanceBodyMud(s,20,paved,warm,true);assert(Math.abs(s.bodyMud!-2.6)<1e-8);assert.equal(bodyMudBand(s.bodyMud),1)
 advanceBodyMud(s,20,paved,warm,true);assert.deepEqual(s,{})
 for(const v of [-1,8.1,null,NaN,Infinity,'4']){assert(!validBodyMud(v));assert.equal(bodyMudBand(v),undefined)}
})
test('actual two physical authoritative swept muddy paths, only public coarse band, legacy clean and exact saved park',()=>{
 const {world:w,scene,a,b,road,van}=bodyMudFixture(['a','b']),s=w.store!,baseline=commonFrame(w),raw=()=>[s.van.bodyMud,road.bodyMud]
 assert.deepEqual(raw(),[undefined,undefined]);assert(!Object.hasOwn(commonState(w).vehicleStatus!,'bodyMudBand'));assert(!JSON.stringify(commonState(w)).includes('bodyMud'))
 const rev=s.rev;advanceBodyMud(s.van,.25,mud,warm,true);advanceBodyMud(road,.25,mud,warm,true);assert.equal(s.rev,rev);assert.equal(commonFrame(w),baseline,'sub-band internal fractions never leak to public frame');delete s.van.bodyMud;delete road.bodyMud
 const inputs=new Map<string,Input>();for(const one of [a,b]){const ticket=interaction(w,one.id)!;assert(!ticket.reason);assert.notEqual(action(w,one.id,'KeyE',zero,false,undefined,Math.random,undefined,ticket.context),false);inputs.set(one.id,{...zero,...one.route})}
 assert.equal(w.driver,a.id);assert.equal(road.driver,b.id)
 const bands=[new Set<number>(),new Set<number>()],before=[{condition:road.condition,body:s.van.frontBody,cargo:s.roots[road.id+'/cargo'].contents.slice()}]
 for(let t=0;t<150;t++){
  tick(w,inputs);const v=raw();v.forEach((value,i)=>bands[i].add(bodyMudBand(value)??0))
  if(bodyMudBand(v[0])===2)inputs.set(a.id,zero);if(bodyMudBand(v[1])===2)inputs.set(b.id,zero)
  if(bodyMudBand(v[0])===2&&bodyMudBand(v[1])===2&&Math.abs(van.speed??0)<.04&&Math.abs(road.speed)<.04)break
 }
 assert(bands.every(one=>one.has(1)&&one.has(2)),JSON.stringify(raw()));assert(distance(van,a.start)>=4&&distance(road,b.start)>=4);assert.equal(road.condition,before[0].condition);assert.equal(s.van.frontBody,before[0].body);assert.deepEqual(s.roots[road.id+'/cargo'].contents,before[0].cargo)
 const p=JSON.parse(commonFrame(w)+'}');assert.equal(p.vehicleStatus.bodyMudBand,2);assert.equal(p.roadVehicles.find((v:typeof road)=>v.id===road.id).bodyMudBand,2);assert(!('bodyMud' in p.vehicleStatus));assert(!('bodyMud' in p.roadVehicles.find((v:typeof road)=>v.id===road.id)))
 assert(w.roadVehicles!.filter(v=>v!==road).every(v=>v.bodyMud===undefined),'other parked physical bodies clean')
 const fixed=raw();for(let i=0;i<8;i++)tick(w,inputs);assert.deepEqual(raw(),fixed,'parked actual bodies never accumulate or wash')
 for(const id of ['a','b']){const ticket=interaction(w,id)!;assert(!ticket.reason);action(w,id,'KeyE',zero,false,undefined,Math.random,undefined,ticket.context)}
 assert(!w.driver&&!road.driver);const saved=structuredClone(w),loaded=restore(saved,w.region,scene);assert.equal(loaded.store!.van.bodyMud,fixed[0]);assert.equal(loaded.roadVehicles!.find(v=>v.id===road.id)!.bodyMud,fixed[1]);assert(verify(loaded.store!))
 const legacy=structuredClone(w);delete legacy.store!.van.bodyMud;const lr=legacy.roadVehicles!.find(v=>v.id===road.id)!;delete lr.bodyMud;lr.bodyMudBand=2;const old=restore(legacy,w.region,scene);assert.equal(commonState(old).vehicleStatus?.bodyMudBand,undefined);assert.equal(commonState(old).roadVehicles!.find(v=>v.id===road.id)!.bodyMudBand,undefined)
 const badVan=structuredClone(w);badVan.store!.van.bodyMud=NaN;assert.throws(()=>restore(badVan,w.region,scene),/грязь кузова фургона/)
 const badRoad=structuredClone(w);badRoad.roadVehicles!.find(v=>v.id===road.id)!.bodyMud=9;assert.throws(()=>restore(badRoad,w.region,scene),/грязь кузова/)
 console.log('ROTLINE_Q12_MUD_FOCUS '+JSON.stringify({actualRegion:w.region,vanMetres:distance(van,a.start),roadMetres:distance(road,b.start),raw:fixed,bands:bands.map(x=>[...x]),sameRestart:true}))
})
