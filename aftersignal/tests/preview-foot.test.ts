import test from 'node:test'
import assert from 'node:assert/strict'
import {proceduralMotionFixture} from './procedural-motion-fixture.ts'
import {move,clear} from '../sim.ts'
import {continuousMotionFixture} from './continuous-motion-fixture.ts'
import {moveInScene,ordinaryWalk,runningSpeed,slowWalk,quietWalk} from '../worldgen/locomotion.ts'
import {cells,around,distance} from '../worldgen/spatial.ts'
import {previewFoot,footCorrectionSafe,publicFootEligible,localFootSpeed,previewProceduralFoot,proceduralCorrectionSafe} from '../network/preview-foot.ts'
test('actual mapped interior, native speed/collision/loaded tile parity and real obstructing wall',()=>{
 const ids:['a','b']=['a','b'],{world,scene,fixture}=continuousMotionFixture(ids)
 // Actual browser stream is bounded to the locally loaded warm cells.
 const warm=new Set(cells(around(fixture.start,128))),client={...scene,warm}
 const base={...fixture.start},p=world.players.a
 assert(publicFootEligible(world,'a'))
 for(const [run,slow,quiet,speed] of [[false,false,false,ordinaryWalk],[true,false,false,runningSpeed],[false,true,false,slowWalk],[false,false,true,quietWalk]] as const){
  const control={...fixture.direction,run,slow,quiet},orig={...base},pred={...base}
  assert.equal(localFootSpeed(world,'a',control),speed)
  for(let i=0;i<5;i++){
   moveInScene(scene,world,orig,control,speed)
   const next=previewFoot(client,world,base,pred,control,50,speed);assert(next)
   Object.assign(pred,next);assert(distance(orig,pred)<1e-8,'same real native fixed step')
  }
 }
 const stopped={...fixture.wall};assert(!previewFoot({...client,warm:new Set()},world,stopped,stopped,{...fixture.direction,run:false,slow:false,quiet:false},50,ordinaryWalk))
 const next=previewFoot(client,world,stopped,stopped,{...fixture.direction,run:false,slow:false,quiet:false},50,ordinaryWalk)
 assert(next);assert(distance(stopped,next)<1e-6,'both native axes physically blocked at same real wall')
 assert(footCorrectionSafe(client,world,stopped,stopped,next))
 assert(!footCorrectionSafe(client,world,base,base,{x:base.x+3,y:base.y,level:0}),'bounded speculative lead')
 assert(!footCorrectionSafe(client,world,base,base,{...base,level:1}),'no other floor interpolation')
 p.vital.down={at:world.t,until:world.t+100,root:'test',loadout:{} as any};assert(!publicFootEligible(world,'a'),'real life interruption rejects local move')
})

test('actual no-geo fallback native axis walking, lead freeze, genuine closed facade and read-only state',()=>{
 const {world,fixture}=proceduralMotionFixture('a'),base={...fixture.start},original={...base},predicted={...base}
 assert(publicFootEligible(world,'a'));assert.equal(world.geo,undefined)
 const snapshot=JSON.stringify(world)
 for(let i=0;i<12;i++){
  move(world,original,fixture.control,ordinaryWalk)
  const next=previewProceduralFoot(world,base,predicted,fixture.control,50,ordinaryWalk);assert(next)
  Object.assign(predicted,next);assert(distance(original,predicted)<1e-8)
 }
 const sprint={...fixture.control,run:true},cap={...base}
 for(let i=0;i<15;i++){
  const next=previewProceduralFoot(world,base,cap,sprint,50,runningSpeed);assert(next)
  assert(distance(base,next)<=2.7001);Object.assign(cap,next)
 }
 assert(distance(base,cap)>2.35)
 const frozen=previewProceduralFoot(world,base,cap,sprint,50,runningSpeed);assert(frozen);assert(distance(frozen,cap)<1e-8)
 const stopped={...fixture.wall}
 const hit=previewProceduralFoot(world,stopped,stopped,fixture.control,50,ordinaryWalk);assert(hit);assert(distance(stopped,hit)<1e-8)
 assert(proceduralCorrectionSafe(world,stopped,stopped,hit))
 const behind={...stopped,y:stopped.y+1.5};assert(clear(world,behind));assert(!proceduralCorrectionSafe(world,stopped,stopped,behind),'closed real facade prevents correction through wall')
 assert.equal(JSON.stringify(world),snapshot,'preview does not mutate any actual player, save, inventory, site or event')
})
