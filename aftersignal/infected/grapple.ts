import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {level} from '../characters/growth.ts'
import {identifyMob} from '../characters/defence.ts'
import {emit} from '../sound/events.ts'
import {collapse} from '../survival/lifecycle.ts'
import {localHit,protection,wound} from '../survival/trauma.ts'
import {dist,visible,type Input,type Mob,type World} from '../sim.ts'
import {stream} from '../worldgen/spatial.ts'

export const graspWindupTicks=16
export type Grasp={target:string,life:number,start:number,arm?:0|1,lockedAt?:number,progress:number}
export const held=(w:World,id:string)=>w.mobs.some(m=>m.grasp?.target===id&&m.grasp.lockedAt!==undefined)

/** Only a living body with a working arm can hold one target. */
export function beginGrasp(w:World,m:Mob,id:string){
 const p=w.players[id]
 if(!p||!p.online||p.hp<=0||m.hp<=0||m.grasp||
  m.arms?.every(damage=>damage>=45)||w.mobs.filter(z=>z.grasp?.target===id).length>=2||
  dist(m,p)>1.25||!visible(w,m,p,false))return false
 const arm=m.arms?.[0]!==undefined&&m.arms[0]>=45?1:0
 m.grasp={target:id,life:p.vital.life,start:w.t,progress:0,arm}
 w.settlement.changes++
 return true
}
export function clearGrasp(w:World,m:Mob){
 if(m.grasp){delete m.grasp;w.settlement.changes++}
}
export function advanceGrasp(w:World,m:Mob,inputs:Map<string,Input>){
 const g=m.grasp
 if(!g)return false
 const p=w.players[g.target],d=inputs.get(g.target)
 if(m.hp<=0||!p||!p.online||!d||p.hp<=0||p.vital.life!==g.life||inAnyVehicle(w,g.target)||
  m.arms?.every(damage=>damage>=45)||g.arm!==undefined&&(m.arms?.[g.arm]??0)>=45||dist(m,p)>1.25||!visible(w,m,p,false)){
  clearGrasp(w,m);return false
 }
 if(g.lockedAt===undefined){
  if(w.t-g.start<graspWindupTicks)return true
  g.lockedAt=w.t
  emit(w,{x:p.x,y:p.y,level:p.level,t:w.t,type:'grasp',emitter:identifyMob(w,m)})
  w.settlement.changes++
 }
 if((d.resist||d.autoResist)&&p.energy>0){
  p.energy=Math.max(0,p.energy-.25)
  g.progress++
  const duration=Math.max(12,36-level(p,'strength')*2)
  if(g.progress>=duration){clearGrasp(w,m);m.stagger=w.t+8;return false}
 }else if(g.progress)g.progress=0
 if(w.t-g.lockedAt>=40){
  const zone=m.form==='crawling'?6+(w.t%6):2+(w.t%4),layers=protection(w,g.target,zone)
  const roll=stream(w.store?.seed??w.region,'bite',g.target+'/'+g.life+'/'+identifyMob(w,m),g.start)()
  const penetrated=roll<localHit(1,layers,0)
  wound(w,g.target,zone,12,penetrated?'bite':'bruise')
  emit(w,{x:p.x,y:p.y,level:p.level,t:w.t,type:'hurt'})
  clearGrasp(w,m)
  if(p.hp<=0)collapse(w,g.target)
  return false
 }
 return true
}
