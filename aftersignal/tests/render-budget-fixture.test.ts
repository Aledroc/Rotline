import test from 'node:test'
import assert from 'node:assert/strict'
import {renderBudgetFixture} from './render-budget-fixture.ts'
import {livingViewCone,inLivingView} from '../infected/view-cone.ts'
import {clear,visible} from '../sim.ts'
import {roadKinds} from '../worldgen/road-vehicle-state.ts'
import {distance} from '../worldgen/spatial.ts'
test('current actual stress save: 120 separate living IDs inside real calm FOV/LOS, native 12 models/rain/fires and real foot path',()=>{
 const {world:w,id,fan,origin,storm,layout}=renderBudgetFixture(['a','b','c']),p=w.players[id],cone=livingViewCone(p,p.motion.yaw,false)
 assert.equal(w.roadVehicles?.length,11);assert.deepEqual(w.roadVehicles?.map(v=>v.kind),roadKinds)
 assert.equal(w.mobs.length,120);assert.equal(new Set(w.mobs.map(m=>m.uid)).size,120)
 assert(w.mobs.every(m=>m.hp>0&&inLivingView(cone,m)&&visible(w,p,m)&&clear(w,m)))
 for(let i=0;i<w.mobs.length;i++)for(let j=i+1;j<w.mobs.length;j++)assert(distance(w.mobs[i],w.mobs[j])>=1.2499)
 assert(storm.rain>=.75&&layout.fires.length===2&&fan.heldPath>=2.4)
 console.log('ROTLINE_CURRENT_RENDER_FIXTURE '+JSON.stringify({region:w.region,origin,dir:fan.dir,yaw:fan.yaw,actualForwardCandidates:fan.preflightCount,preparedVisible:120,separation:1.25,actualPath:fan.heldPath,rain:storm.rain,fires:layout.fires.length,vehicles:12}))
})
