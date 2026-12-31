import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,dist,visible,type World,type Mob} from '../sim.ts'
import {detect} from '../infected/perception.ts'
import {scene} from './ward.ts'
import {setOpen} from '../worldgen/scene.ts'
import {floorOf} from '../interiors/layout.ts'
function priorDetect(w:World,m:Mob,players=Object.entries(w.players)){
 const state=m.sight??={yaw:0,progress:{}}
 const minutes=(1100+Math.floor(w.t/50))%1440
 const range=minutes<360||minutes>=1200?8:24
 const facingX=Math.cos(state.yaw),facingY=Math.sin(state.yaw),cone=Math.cos(55*Math.PI/180)
 let focus:string|undefined,nearest=Infinity
 
 for(const [id,p] of players){
  if(!p.online||p.hp<=0||id===w.driver){delete state.progress[id];continue}
  const d=dist(m,p),dx=p.x-m.x,dy=p.y-m.y
  const crouch=p.motion.crouch>.5?.7:1
  const r=range*crouch
  const facing=d<1.1||dx*facingX+dy*facingY>=cone*d
  // Shoulder ray is needed only if the centre is in range/cone but obscured.
  const seen=d<r&&facing&&(visible(w,m,p)||visible(w,m,d?{x:p.x-dy/d*.22,y:p.y+dx/d*.22,level:p.level}:p))
  const previous=state.progress[id]??0
  const value=seen?Math.min(1,previous+1/(20*(.2+1.4*Math.min(1,d/r)))):Math.max(0,previous-1/60)
  if(value)state.progress[id]=value
  else delete state.progress[id]
  if(seen&&value>=1&&d<nearest){focus=id;nearest=d}
 }
 if(focus){
  const p=w.players[focus]
  delete state.search
  state.last={x:p.x,y:p.y,level:p.level,until:w.t+200}
 }
 return focus
}
test('Stationary sight memo is exact across real door revisions and movement',()=>{
 const w=district('training',scene)
 const plan=scene.plans.get(w.sites[3].plan!)!,side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 const heavy=floorOf(scene,plan)!.walls.find(e=>e.heavy)!
 const p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1013.7,y:971,level:0})
 const mob:Mob={x:1010,y:966,level:0,hp:100,cool:0,sight:{yaw:Math.atan2(5,3.7),progress:{p:.1}}}
 const prior:Mob=JSON.parse(JSON.stringify(mob))
 function compare(n:number){for(let i=0;i<n;i++){w.t++;assert.equal(detect(w,mob),priorDetect(w,prior));assert.deepEqual(mob.sight,prior.sight)}}
 compare(8)
 setOpen(w,side,true);compare(8)
 setOpen(w,heavy,true);compare(8)
 setOpen(w,side,false);compare(8)
 p.x+=.23;compare(8)
 mob.y+=.21;prior.y+=.21;compare(8)
 p.level=1;compare(8)
 p.level=0;compare(8)
 // Replacing a restored patch map must invalidate even without a runtime revision.
 w.geo!.changes={...w.geo!.changes,[side.id]:{open:true}};compare(8)
 // More than the memo bound still evaluates all profiles and preserves ordering.
 for(let i=0;i<80;i++){
  const q=w.players['more-'+i]=spawnHero(w,'mechanic',i)
  Object.assign(q,{x:p.x+(i%5)*.11,y:p.y+Math.floor(i/5)*.05,level:0})
 }
 compare(8)
})
