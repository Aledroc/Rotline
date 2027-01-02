import assert from 'node:assert/strict'
import {backlitWindowFixture,ids} from '../tests/backlit-window-fixture.ts'
import {detect,createBacklitSight,infectedSightRange,backlitRange} from '../infected/perception.ts'
import {detect as oldDetect} from '../infected/perception-parent-backlit.ts'
import {change,bindScene,planAt,traversable} from '../worldgen/scene.ts'
import {clear,dist,visible,tick} from '../sim.ts'
import {offset,axis} from '../worldgen/shape.ts'
const f=backlitWindowFixture(),{world:w,scene,mob:m,target,at,dir,pane}=f,p=w.players[ids[0]],peer=w.players[ids[1]],yaw=m.sight.yaw
const entries=Object.entries(w.players)
function sequence(impl,body=m,useBright=true,count=64){
 body.sight={yaw:body.sight?.yaw??yaw,progress:{}}
 let acquired=0
 for(let i=1;i<=count;i++){
  const range=infectedSightRange(w),ctx=useBright?createBacklitSight(w,range):undefined
  if(impl(w,body,entries,undefined,undefined,range,undefined,ctx)===ids[0]&&!acquired)acquired=i
 }
 return {acquired,progress:body.sight.progress[ids[0]]??0}
}
assert.equal(infectedSightRange(w),24)
const old=sequence(oldDetect),now=sequence(detect);assert.equal(old.acquired,0);assert.equal(now.acquired,32);assert(now.progress===1)
const ctx=createBacklitSight(w,24),d=dist(m,p),dx=p.x-m.x,dy=p.y-m.y;assert(ctx?.(m,p,d,dx,dy),'actual current physical backlight')
change(w,pane.id,{curtain:true});assert(visible(w,m,p,true),'actual centre ray remains clear when only the BACKGROUND is curtained');assert(!ctx(m,p,d,dx,dy),'same-pass actual geometry revision invalidates optical cue');const closed=sequence(detect);assert.equal(closed.acquired,0)
change(w,pane.id,{curtain:false,windowBoards:80});const boarded=sequence(detect);assert.equal(boarded.acquired,0)
change(w,pane.id,{windowBoards:0});m.sight.yaw=yaw+Math.PI;const rear=sequence(detect);assert.equal(rear.acquired,0);m.sight.yaw=yaw
p.motion.crouch=1;const crouched=sequence(detect);assert.equal(crouched.acquired,0);p.motion.crouch=0
const time=w.t;w.t=28000;assert.equal(infectedSightRange(w),8);const night=sequence(detect);assert.equal(night.acquired,0);w.t=time
const calendar=w.geo.calendarStart;delete w.geo.calendarStart;assert.equal(createBacklitSight(w,24),undefined);const legacy=sequence(detect);assert.equal(legacy.acquired,0);w.geo.calendarStart=calendar
// Existing native range remains exactly the same for another real actual
// clear point on this same mapped line. No new shoulder or legacy behavior.
const ordinary=[2,2.4,3,3.5].map(x=>({...offset(at,dir,x),level:0})).find(a=>clear(w,a)&&visible(w,a,p,true)&&dist(a,p)<24)
assert(ordinary);const oldMob={...m,...ordinary,sight:{yaw,progress:{}}},newMob=structuredClone(oldMob)
const ordinaryOld=sequence(oldDetect,oldMob),ordinaryNew=sequence(detect,newMob);assert.deepEqual(ordinaryNew,ordinaryOld);assert.deepEqual(newMob.sight,oldMob.sight)
const distant={...offset(at,dir,-3),level:0};assert(dist(distant,p)>24*backlitRange);const over=sequence(detect,{...m,...distant,sight:{yaw,progress:{}}});assert.equal(over.acquired,0)
// Actual unobstructed direction test above must not become omniscience.
// Select a genuinely physically clear point on a blocked native segment,
// if possible in this actual same plan, and require no new acquisition.
let wall
for(const a of [.08,-.08,.16,-.16,.24,-.24,.4,-.4,.65,-.65]){const angle=yaw+Math.PI+a,point={x:p.x+25.25*Math.cos(angle),y:p.y+25.25*Math.sin(angle),level:0};if(clear(w,point)&&!visible(w,point,p,true)){wall=point;break}}
assert(wall,'actual native blocked centre comparison');const blocked=sequence(detect,{...m,...wall,sight:{yaw:Math.atan2(p.y-wall.y,p.x-wall.x),progress:{}}});assert.equal(blocked.acquired,0)
// Genuine simulation step after acquisition, with actual physical geometry.
const direct=f.world;direct.mobs[0].sight={yaw,progress:{}};delete direct.mobs[0].stagger
for(const p of Object.values(direct.players))p.online=true
const before={...m};const input=new Map(ids.map(id=>[id,{x:0,y:0,run:false,slow:false}]))
for(let i=0;i<48;i++)tick(direct,input)
const meters=dist(m,before);assert(meters>.35&&m.sight.last&&dist(m.sight.last,target)<.001,'actual full simulation acquires and walks '+JSON.stringify({meters,last:m.sight.last,progress:m.sight.progress}))
console.log('ROTLINE_Q21_BACKLIGHT_FOCUS '+JSON.stringify({plan:f.plan,pane:pane.id,distance:d,old,now,closed,boarded,rear,crouched,night,legacy,ordinaryOld,ordinaryNew,over,wall,blocked,meters,sun:f.sky.altitude,peer:peer.online,actualFullTick:true}))
