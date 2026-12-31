import {dist,visible,type Mob,type World} from '../sim.ts'
import type {Position} from '../worldgen/scene.ts'

export type Sight={yaw:number,progress:Record<string,number>,last?:Position & {until:number},
 search?:{until:number,points:Position[],next:number},alertReady?:number}

/** Detection and last-seen position belong to this body, including across saves. */
export function detect(w:World,m:Mob,players=Object.entries(w.players)){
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
