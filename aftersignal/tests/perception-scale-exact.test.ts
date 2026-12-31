import assert from 'node:assert/strict'
import test from 'node:test'
import {dist,visible,district,spawnHero,type Mob,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {bindScene} from '../worldgen/scene.ts'
import {detect} from '../infected/perception.ts'
import {observeThreat,identifyMob} from '../characters/defence.ts'
import {practice} from '../characters/growth.ts'

/** Reference is the exact pre-optimization loop at ace63ef. */
function referenceDetect(w:World,m:Mob){
 const state=m.sight??={yaw:0,progress:{}}
 const minutes=(1100+Math.floor(w.t/50))%1440
 const range=minutes<360||minutes>=1200?8:24
 let focus:string|undefined,nearest=Infinity
 for(const [id,p] of Object.entries(w.players)){
  if(!p.online||p.hp<=0||id===w.driver){delete state.progress[id];continue}
  const d=dist(m,p),dx=p.x-m.x,dy=p.y-m.y
  const crouch=p.motion.crouch>.5?.7:1,r=range*crouch
  const facing=d<1.1||dx*Math.cos(state.yaw)+dy*Math.sin(state.yaw)>=Math.cos(55*Math.PI/180)*d
  const shoulder=d?{x:p.x-dy/d*.22,y:p.y+dx/d*.22,level:p.level}:p
  const seen=d<r&&facing&&(visible(w,m,p)||visible(w,m,shoulder))
  const previous=state.progress[id]??0,time=.2+1.4*Math.min(1,d/r)
  const value=seen?Math.min(1,previous+1/(20*time)):Math.max(0,previous-1/60)
  if(value)state.progress[id]=value
  else delete state.progress[id]
  if(seen&&value>=1&&d<nearest){focus=id;nearest=d}
 }
 if(focus){const p=w.players[focus];delete state.search;state.last={x:p.x,y:p.y,level:p.level,until:w.t+200}}
 return focus
}
function referenceThreat(w:World,m:Mob,focus?:string){
 const uid=identifyMob(w,m)
 for(const [id,p] of Object.entries(w.players)){
  if(!p.online||p.hp<=0||p.wake||w.driver===id)continue
  const d=dist(m,p),entry=p.book.avoiding?.[uid]
  if(entry&&w.t-entry.at>400){delete p.book.avoiding![uid];continue}
  if(d<13&&visible(w,p,m)){
   if(!entry){if(focus===id||p.motion.crouch>.5)(p.book.avoiding??={})[uid]={at:w.t,x:p.x,y:p.y,seen:focus===id}}
   else if(focus===id)entry.seen=true
  }else if(entry&&(d>14||!visible(w,p,m,false))&&dist(p,entry)>=4){
   delete p.book.avoiding![uid]
   if(!entry.seen)practice(w,id,{skill:'stealth',op:'elude',object:uid,source:'Обход угрозы'})
  }
 }
}
test('AI · exact perception and stealth state with 64 players',()=>{
 const scene=buildScene('training'),old=district('training',scene)
 const centre={x:1013.7,y:971,level:0}
 for(let i=0;i<64;i++){
  const p=old.players['p'+i]=spawnHero(old,'mechanic',i)
  Object.assign(p,{x:centre.x+(i%8-4)*2.1,y:centre.y+(Math.floor(i/8)-4)*2.1,level:i%7===0?1:0,online:i%11!==0})
  p.motion.crouch=i%3===0?1:0
 }
 const mob=old.mobs[0];Object.assign(mob,centre);mob.sight={yaw:0,progress:{}}
 const fresh=structuredClone(old);bindScene(fresh,scene)
 for(let tick=0;tick<24;tick++){
  for(const w of [old,fresh]){
   w.t=tick*25
   w.driver=tick%3===0?'p1':''
   for(let i=0;i<64;i++){
    const p=w.players['p'+i]
    p.x+=i%2?.65:-.25;p.motion.crouch=(i+tick)%3===0?1:0
   }
   w.mobs[0].sight!.yaw=tick*Math.PI/7
  }
  const a=referenceDetect(old,old.mobs[0]),b=detect(fresh,fresh.mobs[0],Object.entries(fresh.players))
  assert.equal(a,b);assert.deepEqual(old.mobs[0].sight,fresh.mobs[0].sight)
  referenceThreat(old,old.mobs[0],a);observeThreat(fresh,fresh.mobs[0],b,Object.entries(fresh.players))
  for(let i=0;i<64;i++)assert.deepEqual(old.players['p'+i].book,fresh.players['p'+i].book)
 }
})
