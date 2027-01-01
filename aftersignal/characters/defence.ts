import {inAnyVehicle,inMobVehicle} from '../worldgen/van-seats.ts'
import {emit} from '../sound/events.ts'
import {dist,move,visible,type Mob,type Point,type World} from '../sim.ts'
import {level,practice} from './growth.ts'
import {notify} from '../inventory/actors.ts'
import {clearGrasp,held} from '../infected/grapple.ts'

export type Push={start:number,x:number,y:number,weak:boolean,hp:number,duration:number}
export function identifyMob(w:World,m:Mob){
 if(!m.uid)m.uid='z'+(++w.nextMob).toString(36)
 return m.uid
}
export function startPush(w:World,id:string,aim:Point){
 const p=w.players[id],trained=level(p,'melee')
 if(p.push||p.cool||p.hp<=0||inAnyVehicle(w,id)||held(w,id))return
 if(p.carry.hands>=2){notify(w,id,'Для толчка нужна свободная рука');return}
 const angle=aim.x||aim.y?Math.atan2(aim.y,aim.x):p.motion.yaw
 const cost=trained>=7?7:9
 const weak=p.energy<cost,duration=weak?22:trained>=3?9:11
 p.energy=Math.max(0,p.energy-cost)
 p.rest=0;p.cool=duration;p.motion.yaw=angle
 p.push={start:w.t,x:Math.cos(angle),y:Math.sin(angle),weak,hp:p.hp,duration}
}
export function advancePush(w:World,id:string){
 const p=w.players[id],push=p.push
 if(!push)return
 const elapsed=w.t-push.start
 if(elapsed>=push.duration||p.hp<=0||p.hp<push.hp-1||inAnyVehicle(w,id)||p.wake||p.job||p.packing){
  delete p.push
  return
 }
 p.motion.yaw=Math.atan2(push.y,push.x)
 if(elapsed!==4)return
 const z=w.mobs.filter(m=>m.hp>0&&dist(m,p)<=1.4&&
  (m.x-p.x)*push.x+(m.y-p.y)*push.y>=.6*dist(m,p)&&visible(w,p,m,false))
  .sort((a,b)=>dist(p,a)-dist(p,b))[0]
 if(!z)return
 const guard=p.role==='guard'
 const heavy=z.form==='heavy'&&!guard
 const distance=(push.weak?.22:guard?1.12:.84)*(heavy?.35:1)
 const start={x:z.x,y:z.y}
 for(let i=0;i<6;i++)move(w,z,push,distance*20/6)
 const repelled=z.strike?.target===id&&!z.strike.hit&&w.t-z.strike.start<12
 const blocked=dist(z,start)<distance*.5
 if(blocked&&!guard)p.cool+=4
 if(!heavy&&(!blocked||guard||!push.weak)){
  clearGrasp(w,z)
  z.strike=undefined
  z.stagger=w.t+(push.weak?3:guard?13:9)
  z.cool=Math.max(z.cool,z.stagger-w.t+2)
  if(repelled)practice(w,id,{skill:'melee',op:'parry',object:identifyMob(w,z),source:'Отражение удара'})
 }
 emit(w,{x:z.x,y:z.y,level:z.level,t:w.t,type:'push',radius:5})
}

export type Avoidance={at:number,x:number,y:number,seen:boolean}
export function observeThreat(w:World,m:Mob,focus?:string,players=Object.entries(w.players),initialOccupants?:ReadonlySet<string>){
 const uid=identifyMob(w,m)
 for(const [id,p] of players){
  if(!p.online||p.hp<=0||p.wake)continue
  const entry=p.book.avoiding?.[uid]
  // Without an existing entry, only focused or crouched actors can create one.
  // A visibility ray for anyone else cannot affect progress, XP or state.
  if(!entry&&focus!==id&&!(p.motion.crouch>.5))continue
  if(inMobVehicle(w,id,initialOccupants))continue
  const d=dist(m,p)
  if(entry&&w.t-entry.at>400){
   delete p.book.avoiding![uid]
   continue
  }
  if(d<13&&visible(w,p,m)){
   if(!entry){
    if(focus===id||p.motion.crouch>.5)(p.book.avoiding??={})[uid]={at:w.t,x:p.x,y:p.y,seen:focus===id}
   }else if(focus===id)entry.seen=true
  }else if(entry&&(d>14||!visible(w,p,m,false))&&dist(p,entry)>=4){
   delete p.book.avoiding![uid]
   if(!entry.seen)practice(w,id,{skill:'stealth',op:'elude',object:uid,source:'Обход угрозы'})
  }
 }
}
