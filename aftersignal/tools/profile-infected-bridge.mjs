import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {bridgeFixture,physicalStep,sameDeck} from '../tests/infected-bridge-fixture.ts'
import {direction} from '../infected/navigation.ts'
import {tick} from '../sim.ts'
import {makeSimDetail} from '../profiling/sim-detail.ts'
import {distance} from '../worldgen/spatial.ts'
const variant=process.env.ROTLINE_BRIDGE_VARIANT??'new',f=bridgeFixture(['p','q'],1),m=f.bodies[0],target=f.bridge.end;let entered=false,exited=false,travel=0
for(let i=0;i<330;i++){f.w.t++;const d=direction(f.w,m,target);if(d)travel+=physicalStep(f.w,f.scene,m,{x:m.x+d.x,y:m.y+d.y});if(m.track?.lane===f.bridge.lane.id)entered=true;else if(entered&&!m.track)exited=true;if(sameDeck(m,target)&&distance(m,target)<.23)break}
if(variant==='old')assert.ok(!exited||distance(m,target)>.25,'exact prior ground-grid navigator never completed the actual native crossing');else assert.ok(entered&&exited&&distance(m,target)<.25)
const load=bridgeFixture(['p','q'],120),inputs=new Map(load.ids.map(id=>[id,{x:0,y:0,run:false,slow:false}])),samples=[],enteredIds=new Set(),crossedIds=new Set();let hp=0
// Representative local actual 20Hz simulation, not a TCP/server capacity
// claim; both runs are the same real OSM approach, actual cues and 120 bodies.
for(let i=0;i<120;i++){const stats=makeSimDetail(),start=performance.now();tick(load.w,inputs,stats);samples.push({tick:performance.now()-start,move:stats.mobMove,perception:stats.mobPerception,hearing:stats.mobHearing});for(const m of load.bodies){if(m.track?.lane===load.bridge.lane.id)enteredIds.add(m.uid);else if(enteredIds.has(m.uid)&&!m.track)crossedIds.add(m.uid)}hp=load.bodies.filter(m=>m.hp>0).length}
const percentile=(k,n)=>{const a=samples.map(v=>v[k]).sort((a,b)=>a-b);return a[Math.ceil(a.length*n)-1]},report={variant,actualSingle:{entered,exited,travel,remaining:distance(m,target)},bodies:120,living:hp,entered:enteredIds.size,crossed:crossedIds.size,ticks:samples.length,ms:Object.fromEntries(['tick','move','perception','hearing'].map(k=>[k,{p95:percentile(k,.95),p99:percentile(k,.99),max:percentile(k,1)}]))};if(variant==='new')assert.ok(enteredIds.size>=60,'actual crowd progress toward the mapped bridge');console.log('ROTLINE_REAL_BRIDGE_PROFILE '+JSON.stringify(report));if(process.env.ROTLINE_BRIDGE_REPORT)writeFileSync(process.env.ROTLINE_BRIDGE_REPORT,JSON.stringify(report))
