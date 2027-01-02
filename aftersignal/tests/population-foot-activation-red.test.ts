import assert from 'node:assert/strict'
import test from 'node:test'
import {populationFootActivationFixture} from './population-foot-activation-fixture.ts'
import {populationStep} from '../infected/population.ts'
import {visible,type Input} from '../sim.ts'
import {inLivingView,livingViewCone} from '../infected/view-cone.ts'
import {distance} from '../worldgen/spatial.ts'
// Exact accepted parent: current native foot max42, actual legacy observer
// radius min256 is the server clamp, not the actual living view.
test('current real open reserve remains indefinitely queued outside native view with actual old conservative observer radius',()=>{
 const {world:w,route,group}=populationFootActivationFixture(['a','b']),p=w.players.a
 w.players.b.online=false;const rootCount=Object.keys(w.store!.roots).length
 assert(visible(w,p,route.point));assert(!inLivingView(livingViewCone(p,route.yaw,true),route.point))
 const controls=new Map<string,Input>([['a',{x:0,y:0,run:false,slow:false,viewRadius:256}]])
 for(let t=1;t<=25;t++){w.t=t;populationStep(w,controls)}
 assert.deepEqual(group.pending,[0]);assert.equal(w.mobs.length,0);assert.equal(Object.keys(w.store!.roots).length,rootCount)
 console.log('ROTLINE_Q04_ACTIVATION_BASELINE '+JSON.stringify({region:w.region,point:route.point,far:route.far,near:route.near,dir:route.dir,actualDistance:distance(p,route.point),actualLOS:true,currentMaxAimVisible:false,oldRadius:256,actualPopulationPasses:5,pending:group.pending.length,active:w.mobs.length,newRoots:0}))
})
