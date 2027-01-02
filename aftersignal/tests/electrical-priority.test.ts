import test from 'node:test'
import assert from 'node:assert/strict'
import {priorityFixture} from './electrical-priority-fixture.ts'
import {powerPriority,priorityStatus,setPowerPriority} from '../inventory/power-priority.ts'
import {roomOptions,useRoom,exactIntentOf,cancelRoomJob} from '../interiors/actions.ts'
import {tick,action,loadWatts,clear} from '../sim.ts'
import {fieldInsights} from '../characters/expertise.ts'
import {restore} from '../persistence.ts'
import {verify,rootOf,fluid,touch} from '../inventory/ledger.ts'
import {grant} from '../inventory/actors.ts'
import {generatorPlacement,installGenerator,fuelGenerator,switchGenerator} from '../inventory/generator.ts'
import {generatorEnergy,generatorPublic} from '../inventory/generator-state.ts'
import {conditions} from '../survival/conditions.ts'
import {planAt,waterAt} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
const idle={x:0,y:0,run:false,slow:false},close=(a:number,b:number)=>assert(Math.abs(a-b)<1e-8,JSON.stringify({a,b}))
function select(f:ReturnType<typeof priorityFixture>,line:'fridge'|'radio'|'lamps'|'off'){
 const {w,node,expert,novice}=f,option=roomOptions(w,expert).find(o=>o.subject===node.id&&o.op==='priority-'+line)
 assert(option&&!option.reason&&option.manual);assert.equal(useRoom(w,novice,exactIntentOf(option)),false)
 assert(useRoom(w,expert,exactIntentOf(option)));assert(w.players[expert].job);const end=w.players[expert].job!.until,inputs=new Map([[expert,idle],[novice,idle]])
 while(w.t<end)tick(w,inputs)
 assert(!w.players[expert].job);return option
}
test('Actual mapped main finite circuit: absent exact72W, own skill7 priority48W and only secondary off, no auto-enable, stale/cancel/strict restore',()=>{
 const f=priorityFixture(['a','b']),{w,s,scene,node,expert,novice,source}=f,p=w.players[expert],q=w.players[novice],root=s.roots['home/power']
 const inputs=new Map([[expert,idle],[novice,idle]])
 assert.equal(fieldInsights(w,expert).electricalPriority,true);assert.equal(fieldInsights(w,novice).electricalPriority,undefined);assert(fieldInsights(w,novice).hints.some(t=>t.includes('72 Вт')))
 assert.equal(powerPriority(w),undefined);assert(!roomOptions(w,novice).some(o=>o.op==='priority-fridge'));const start=w.charge
 for(let n=0;n<20;n++)tick(w,new Map());close(start-w.charge,20*72/2700);assert(w.fridge&&w.radio&&w.lamps)
 const opt=roomOptions(w,expert).find(o=>o.op==='priority-fridge')!;assert(useRoom(w,expert,exactIntentOf(opt)));cancelRoomJob(w,p);assert.equal(powerPriority(w),undefined);assert(w.fridge&&w.radio&&w.lamps)
 assert.notEqual(setPowerPriority(w,novice,node.id,'fridge'),'');const beforeSelect=w.charge
 const accepted=select(f,'fridge');close(beforeSelect-w.charge,10*72/2700);assert(powerPriority(w)==='fridge'&&w.fridge&&w.radio&&w.lamps)
 const before=w.charge,rev=root.rev;tick(w,inputs);close(before-w.charge,48/2700);assert(w.fridge&&!w.radio&&!w.lamps&&loadWatts(w)===48);assert(root.rev===rev+1);assert.match(p.notice?.text??'',/Радио, Освещение|Освещение, Радио/);assert.match(q.notice?.text??'',/отключены/);assert.match(priorityStatus(w),/48 Вт.*Радио, Освещение/)
 const shed=w.charge;for(let i=0;i<20;i++)tick(w,inputs);close(shed-w.charge,20*48/2700);assert.equal(root.rev,rev+1,'no repeated ledger mutation every tick')
 assert.equal(s.equipment.power_05,source.id);close(source.charge,w.charge+(w.t%20)*48/2700);assert(source.charge<60);assert.equal(source.parent,root.id)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert(powerPriority(saved)==='fridge'&&saved.fridge&&!saved.radio&&!saved.lamps&&saved.charge===w.charge&&saved.store!.equipment.power_05===source.id);assert(verify(saved.store!))
 const bad=JSON.parse(JSON.stringify(w));bad.geo.changes[node.id].powerPriority='invalid';assert.throws(()=>restore(bad,w.region,scene),/приоритет малого контура/)
 const other=JSON.parse(JSON.stringify(w));other.geo.changes['fake-priority']={powerPriority:'radio'};assert.throws(()=>restore(other,w.region,scene),/приоритет малого контура/)
 assert.equal(useRoom(w,expert,exactIntentOf(accepted)),false,'old exact menu revision invalidated')
 // The selected consumer was actually switched OFF. The other current
 // manual switches are respected; nothing is enabled by priority logic.
 action(w,expert,'Digit1',{x:0,y:0});action(w,expert,'Digit2',{x:0,y:0});action(w,expert,'Digit3',{x:0,y:0});assert(!w.fridge&&w.radio&&w.lamps);const manual=w.charge;tick(w,inputs);assert(!w.fridge&&w.radio&&w.lamps);close(manual-w.charge,24/2700)
 select(f,'off');assert.equal(powerPriority(w),undefined);assert(!w.fridge&&w.radio&&w.lamps);assert(verify(s))
 console.log('ROTLINE_ACTUAL_PRIORITY_SHED '+JSON.stringify({node:node.id,source:source.id,baseline:{load:72,ticks:20,charge:start-20*72/2700},selected:beforeSelect,before,shed,load:48,twentyTickDrain:20*48/2700,oneLedgerRev:true,manualLoad:24,level3Only:true,stale:true,cancel:true,restart:true,noAutoOn:true,sourceSame:true}))
})

test('Actual generator supply bypasses priority; enough reserve preserves all real lines',()=>{
 const high=priorityFixture(['e','n'],100);select(high,'fridge');const beforeHigh=high.w.charge;tick(high.w,new Map());close(beforeHigh-high.w.charge,72/2700);assert(high.w.fridge&&high.w.radio&&high.w.lamps)
 const g=priorityFixture(['g','h']),{w,s,scene,expert,novice}=g;select(g,'fridge');assert(w.fridge&&w.radio&&w.lamps&&w.charge*.9<72)
 // Focused physical test setup for the existing external generator. Find
 // the real legal current mapped placement first, never add fake geometry.
 const base=w.sites[0],machine=grant(w,expert,'power_15')!,bucket=grant(w,novice,'camp_07')!;bucket.fluid=fluid('garage_09',1000);touch(s,bucket);assert(rootOf(s,machine).owner===expert&&rootOf(s,bucket).owner===novice)
 const outside=base.outside!;let here:typeof outside|undefined
 for(let y=-4;y<=4&&!here;y++)for(let x=-4;x<=4&&!here;x++){
  const p={x:outside.x+x,y:outside.y+y,level:0};if(!clear(w,p)||planAt(scene,p)||waterAt(scene,p))continue
  const slot=generatorPlacement(w,p);if(slot&&distance(p,slot)<=1.4)here=p
 }
 assert(here,'actual current mapped outside generator placement');Object.assign(w.players[expert],here);Object.assign(w.players[novice],here)
 assert.equal(installGenerator(w,expert,machine),'');assert.equal(fuelGenerator(w,novice,bucket),'');assert.equal(switchGenerator(w,expert,true),'');assert(generatorPublic(w)?.running)
 const charge=w.charge,fuel=s.van.diesel,resource=machine.durability,expected=generatorEnergy(charge,fuel,resource,72,conditions(w).rain)
 tick(w,new Map());close(w.charge,expected.charge);close(s.van.diesel,expected.fuel);close(machine.durability,expected.durability);assert(w.fridge&&w.radio&&w.lamps&&loadWatts(w)===72)
 assert.equal(powerPriority(w),'fridge');assert(verify(s));console.log('ROTLINE_ACTUAL_PRIORITY_GENERATOR '+JSON.stringify({highLoad:72,highWh:beforeHigh,source:g.source.id,actualGenerator:machine.id,where:generatorPublic(w)?.where,chargeBefore:charge,chargeAfter:w.charge,load:72,fuelBefore:fuel,fuelAfter:s.van.diesel,exactOldGenerator:true}))
})
