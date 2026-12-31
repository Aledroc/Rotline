import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,move,stepRoom,type Input} from '../sim.ts'
import {held} from '../infected/grapple.ts'
import {makeSimDetail,simStages} from '../profiling/sim-detail.ts'
test('idle movement guard and detailed profiler leave exact state unchanged',()=>{
 const original=district('')
 for(let i=0;i<4;i++){const p=original.players['p'+i]=spawnHero(original,'mechanic',i);p.online=true}
 // Keep the fixture deterministic and outside reach. One locked grasp tests
 // the old predicate; zero input still cannot move anything.
 const p=original.players.p0
 original.mobs=[{x:p.x+40,y:p.y+40,hp:100,cool:0,grasp:{target:'p0',life:p.vital.life,start:0,lockedAt:0,progress:0}}]
 const baseline=structuredClone(original),candidate=structuredClone(original)
 const input:Input={x:0,y:0,run:false,slow:false}
 for(const [id,p] of Object.entries(baseline.players))if(!held(baseline,id))move(baseline,p,input,3.6)
 for(const [id,p] of Object.entries(candidate.players))if((input.x||input.y)&&!held(candidate,id))move(candidate,p,input,3.6)
 assert.deepEqual(candidate,baseline)
 // No hostile proximity/random logic. One actual server step with timers
 // disabled vs enabled must preserve all persisted semantic state.
 original.mobs=[];const a=structuredClone(original),b=structuredClone(original)
 const inputs=new Map(Object.keys(a.players).map(id=>[id,{...input}]))
 const detail=makeSimDetail();stepRoom(a,inputs);stepRoom(b,inputs,detail)
 assert.deepEqual(a,b);for(const stage of simStages)assert(Number.isFinite(detail[stage])&&detail[stage]>=0)
})

