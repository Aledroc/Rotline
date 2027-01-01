import assert from 'node:assert/strict'
import test from 'node:test'
import {mappedReserveFixture,hotReserveFixture,litresIn} from './water-reserve-fixture.ts'
import {waterSupply,conditions,metabolism,canSprint} from '../survival/conditions.ts'
import {healthView} from '../survival/aid.ts'
import {hour} from '../characters/growth.ts'
import {heatWaterFactor} from '../survival/thermal.ts'
import {restore} from '../persistence.ts'
import {worldFrame} from '../inventory/public.ts'
import {verify} from '../inventory/ledger.ts'
import {grant} from '../inventory/actors.ts'
import {distance} from '../worldgen/spatial.ts'
const near=(a:number,b:number,tol=.06)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)
test('Actual mapped same XY on another floor and physical nearby neighbor excluded; exact home floor, opened storage and staging count',()=>{
 const f=mappedReserveFixture(),{w,s,selected}=f,a=waterSupply(w);assert.equal(a.scope,'home');assert.equal(a.party,4);assert.equal(a.storedMl,f.expectedStored);assert.equal(a.carriedMl,f.expectedCarried);assert.equal(a.baseMl,2000);assert.equal(a.ml,f.expectedStored+f.expectedCarried+2000);assert.equal(distance(selected.at,selected.above),0);assert.ok(distance(selected.at,selected.near)<8)
 assert.deepEqual(healthView(w,'p').water,a);assert.equal(healthView(w,'q').water,undefined)
 assert.equal(JSON.parse(worldFrame(w,'p')).players.p.vital.waterSampleTicks,undefined)
 const snapshot=JSON.parse(JSON.stringify(w)),r=restore(snapshot,w.region,f.scene);for(const id of f.ids)r.players[id].online=true;assert.deepEqual(waterSupply(r),a);assert.ok(verify(r.store!))
 console.log('ROTLINE_ACTUAL_WATER_SCOPE '+JSON.stringify({testDesignatedActualPlan:selected.home.id,otherFloor:selected.upper.id,neighbor:selected.neighbour.id,sameXY:distance(selected.at,selected.above),neighborMetres:distance(selected.at,selected.near),excludedAboveMl:2000,excludedNeighborMl:1500,opened:f.opened.id,unopened:f.unknown.id,...a}))
})
test('Four actual hot-biome metabolisms, active partial rates, offline/reconnect and legacy unknown partial without changing consumption',()=>{
 const f=hotReserveFixture(),{w,scene,ids}=f;assert.ok(conditions(w).tempC>30)
 const initial=waterSupply(w),fallback=ids.reduce((n,id)=>n+75*1.3*heatWaterFactor(w.players[id].vital.heat??0),0);near(initial.perHour,fallback);assert.equal(initial.party,4);assert.equal(initial.ml,f.expectedMl)
 grant(w,'q','power_05');const start=ids.map(id=>w.players[id].water)
 function step(active:readonly string[],n:number){for(let j=0;j<n;j++){w.t++;for(const id of active){const p=w.players[id],running=id==='r'&&j%200<60&&canSprint(p,w.t)&&!p.winded,moving=id==='q'||running||id==='r'&&j%200<100;metabolism(w,id,moving,running)}}}
 step(ids,hour/2);const partial=waterSupply(w),loss=start.map((v,i)=>(v-w.players[ids[i]].water)*25*2);near(partial.perHour,loss.reduce((a,b)=>a+b));assert.ok(loss[1]>loss[0]);assert.ok(ids.every(id=>w.players[id].vital.waterSampleTicks===hour/2&&w.players[id].vital.drain.length===0))
 const off=w.players.s;off.online=false;const offCost=off.vital.waterCost,offTicks=off.vital.waterSampleTicks!,offWater=off.water;step(ids.slice(0,3),hour*2);assert.equal(off.vital.waterCost,offCost);assert.equal(off.vital.waterSampleTicks,offTicks);assert.equal(off.water,offWater);assert.equal(waterSupply(w).party,3)
 const r=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(r.players.s.vital.waterSampleTicks,hour/2);assert.equal(r.players.s.vital.waterCost,offCost);assert.equal(r.players.s.vital.drain.length,0);for(const id of ids)r.players[id].online=true;assert.equal(waterSupply(r).party,4)
 const s=r.players.s;for(let j=0;j<hour/2;j++){r.t++;metabolism(r,'s',false,false)}assert.equal(s.vital.waterSampleTicks,0);assert.equal(s.vital.drain.length,1);near(s.vital.drain[0],(start[3]-s.water)*25);assert.ok(s.vital.drain[0]>97.5);const completed=s.vital.drain[0]
 // A real old save may know completed hours, but not elapsed active ticks
 // for its current partial. Keep completed rates and start measuring anew.
 s.vital.drain=[75,100];s.vital.waterCost=17;delete s.vital.waterSampleTicks;const before=waterSupply(r);s.vital.waterCost=999;assert.equal(waterSupply(r).perHour,before.perHour);s.vital.waterCost=17;r.t++;metabolism(r,'s',false,false);assert.equal(s.vital.waterSampleTicks,1);assert.deepEqual(s.vital.drain,[75,100]);assert.ok(s.vital.waterCost<1)
 console.log('ROTLINE_ACTUAL_WATER_ACTIVE '+JSON.stringify({temperature:conditions(w).tempC,fallback:initial.perHour,partial:partial.perHour,perParticipant:loss,offlineTicks:offTicks,offlineWorldHours:2,restoredFullSample:completed,realReconnect:true,legacyFullRetained:true,legacyPartialIgnored:true,previousRate:before.perHour}))
})
