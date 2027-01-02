import test from 'node:test'
import assert from 'node:assert/strict'
import {detect} from '../infected/perception.ts'
import {nearStealthFixture} from './near-stealth-fixture.ts'
import {move,clear,visible,type Mob} from '../sim.ts'
import {trackProgress} from '../characters/motion.ts'
import {axis,leftNormal,lerp,offset} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {planAt,type Position} from '../worldgen/scene.ts'
// The previous exact production source is present only in this CI focus.
// A variable import keeps the untracked diagnostic out of the shipped build.
const oldSource='../infected/perception-baseline-near.ts'
const comparing=process.env.ROTLINE_NEAR_COMPARE==='1'
const previous=comparing?(await import(oldSource) as typeof import('../infected/perception.ts')).detect:detect
const fresh=(m:Mob):Mob=>({...m,sight:{yaw:m.sight!.yaw,progress:{}}})
test('Actual rear stillness no longer bypasses the cone; native quiet motion before first footstep, frontal and memory exact',()=>{
 const f=nearStealthFixture(['p','q']),{world:w,p,peer,mob,u,rear,front,far}=f
 peer.online=false
 const old=fresh(mob),now=fresh(mob);let oldAt:number|undefined
 for(let k=0;k<60;k++){w.t++;if(previous(w,old)==='p'&&oldAt===undefined)oldAt=k+1;assert.equal(detect(w,now),undefined);assert.equal(now.sight!.progress.p,undefined)}
 assert.ok(distance(rear,mob)<1.1);if(comparing)assert.ok(oldAt&&old.sight!.last,'actual old omnidirectional stationary rear reproduced');else assert.equal(oldAt,undefined)
 const last={x:p.x,y:p.y,level:0,until:w.t+200};now.sight!.last=last;now.sight!.progress.p=1
 w.t++;assert.equal(detect(w,now),undefined);assert.equal(now.sight!.last,last);assert.equal(now.sight!.progress.p,1-1/60,'existing memory not erased; normal decay exact')
 Object.assign(p,front);p.motion.pace=0
 const oldFront=fresh(mob),newFront=fresh(mob);let frontAt:number|undefined
 for(let k=0;k<10;k++){w.t++;const a=previous(w,oldFront),b=detect(w,newFront);assert.equal(a,b);assert.deepEqual(oldFront.sight,newFront.sight);if(a==='p'&&frontAt===undefined)frontAt=k+1}
 assert.ok(frontAt,'actual stationary frontal cone untouched')
 Object.assign(p,rear);p.motion.pace=0;p.motion.quiet=true;p.motion.crouch=1;p.motion.step=0
 const rearOld=fresh(mob),rearNew=fresh(mob),serial=w.eventSerial;let movingAt:number|undefined,travel=0
 for(let k=0;k<8;k++){
  w.t++;const x=p.x,y=p.y;move(w,p,u,.9);trackProgress(w,'p',x,y,false,false,true)
  travel+=Math.hypot(p.x-x,p.y-y);assert.ok(Math.abs(p.motion.pace-.9)<1e-6&&distance(p,mob)<1.1)
  const a=previous(w,rearOld),b=detect(w,rearNew);assert.equal(a,b);assert.deepEqual(rearOld.sight,rearNew.sight)
  if(b==='p'){movingAt=k+1;break}
 }
 assert.ok(movingAt&&travel>0&&travel<.504&&w.eventSerial===serial&&w.events.every(e=>e.seq<=serial||e.type!=='step'),'real close quiet displacement detects before first shoe step')
 Object.assign(p,far);p.motion.step=0;p.motion.quiet=true
 w.t++;const x=p.x,y=p.y;move(w,p,u,.9);trackProgress(w,'p',x,y,false,false,true)
 assert.ok(distance(p,mob)>1.1&&p.motion.pace>.02);assert.equal(previous(w,fresh(mob)),undefined);assert.equal(detect(w,fresh(mob)),undefined)
 console.log('ROTLINE_REAL_NEAR_STEALTH '+JSON.stringify({rearDistance:distance(rear,mob),oldStationaryAcquiredTick:comparing?oldAt:undefined,newStationaryAcquired:false,frontExactTick:frontAt,movingAcquiredTick:movingAt,actualQuietMetres:travel,noStep:true,lastMemoryExact:true,farRearDenied:true}))
})
test('Actual solid wall keeps both close moving rays blocked; no detection change through an opaque physical boundary',()=>{
 const {world:w,p,peer,mob,scene}=nearStealthFixture(['p','q']);peer.online=false
 let chosen:{at:Position,target:Position,u:{x:number,y:number}}|undefined
 find:for(const plan of scene.map.plans.filter(p=>p.level===0))for(const wall of plan.walls){
  if(wall.kind!=='wall'||distance(wall.a,wall.b)<2.5)continue
  const u=axis(wall.a,wall.b),n=leftNormal(u)
  for(const t of [.5,.3,.7])for(const sign of [-1,1]){
   const mid=lerp(wall.a,wall.b,t),at={...offset(mid,n,.43*sign),level:0},target={...offset(mid,n,-.43*sign),level:0}
   if(!clear(w,at)||!clear(w,target)||planAt(scene,at)||!planAt(scene,target)||visible(w,at,target,true))continue
   const probe={...target};let valid=true
   for(let j=0;j<6;j++){const old={...probe};move(w,probe,u,.9);if(distance(old,probe)<.04||distance(at,probe)>=1.1||visible(w,at,probe,true)){valid=false;break}}
   if(valid){chosen={at,target,u};break find}
  }
 }
 assert.ok(chosen,'actual solid wall, legal near positions and physical tangent movement')
 const {at,target,u}=chosen,m:Mob={...mob,...at,sight:{yaw:Math.atan2(at.y-target.y,at.x-target.x),progress:{}}},old=fresh(m)
 Object.assign(p,target);p.motion.pace=0;p.motion.quiet=true;p.motion.step=0;p.motion.crouch=1
 for(let i=0;i<6;i++){w.t++;const x=p.x,y=p.y;move(w,p,u,.9);trackProgress(w,'p',x,y,false,false,true);assert.ok(p.motion.pace>.02&&distance(p,m)<1.1&&!visible(w,m,p,true));assert.equal(previous(w,old),undefined);assert.equal(detect(w,m),undefined);assert.equal(m.sight!.progress.p,undefined);assert.deepEqual(m.sight,old.sight)}
 console.log('ROTLINE_REAL_NEAR_WALL '+JSON.stringify({at,target,final:p.x===target.x&&p.y===target.y?null:{x:p.x,y:p.y},nearDistance:distance(m,p),actualMoving:p.motion.pace,oldNewDenied:true}))
})
