import assert from 'node:assert/strict'
import {priorityFixture} from '../tests/electrical-priority-fixture.ts'
import {tick,loadWatts} from '../sim.ts'
import {fieldInsights} from '../characters/expertise.ts'
const {w,source,expert,novice,node,region}=priorityFixture(['priority-expert','priority-novice']),initial=w.charge,t=w.t
const hint=fieldInsights(w,novice).hints.find(x=>x.startsWith('Линия'))
assert(hint?.includes('72 Вт'));for(let i=0;i<20;i++)tick(w,new Map())
assert.equal(w.t-t,20);assert(Math.abs(initial-w.charge-20*72/2700)<1e-8);assert(w.fridge&&w.radio&&w.lamps&&loadWatts(w)===72)
console.log('ROTLINE_PRIORITY_ACTUAL_PREFLIGHT '+JSON.stringify({region,node:node.id,source:source.id,startWh:initial,endWh:w.charge,ticks:20,load:loadWatts(w),level3Hint:hint,actualAllOn:true,expert,novice}))
