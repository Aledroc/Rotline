import {reachableVanHeadlight} from '../inventory/van-headlight-service.ts'
import {vanHeadlightRead,damageVanHeadlight} from '../worldgen/van-headlights.ts'
import {reachableRoadHeadlight} from '../inventory/road-headlight-service.ts'
import {roadHeadlightRead,damageRoadHeadlight} from '../worldgen/road-headlights.ts'
import {reachableRoadRearGlass} from '../inventory/road-rear-glass-service.ts'
import {roadRearGlassRead,damageRoadRearGlass} from '../worldgen/road-rear-glass.ts'
import {reachableRoadFrontGlass} from '../inventory/road-front-glass-service.ts'
import {roadFrontGlassRead,damageRoadFrontGlass} from '../worldgen/road-front-glass.ts'
import {reachableRoadWindow} from '../inventory/road-window-service.ts'
import {roadWindowRead,roadWindowPoint,damageRoadWindow} from '../worldgen/road-windows.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {level,practice} from '../characters/growth.ts'
import {identifyMob} from '../characters/defence.ts'
import {held} from '../infected/grapple.ts'
import {hitBody,type HitZone} from '../infected/body.ts'
import {releaseStock} from '../infected/origin.ts'
import {populationDeath} from '../infected/population.ts'
import {notify,personal,wear} from '../inventory/actors.ts'
import {definition} from '../inventory/catalog.ts'
import type {Thing} from '../inventory/model.ts'
import {emit} from '../sound/events.ts'
import {followTurned} from '../survival/lifecycle.ts'
import {clear,dist,visible,type Point,type World} from '../sim.ts'
import {reachableVanWindow} from '../inventory/van-window-service.ts'
import {damageVanWindow,vanWindowPoint,vanWindowRead} from '../worldgen/van-windows.ts'
import {meleeSpecs} from './melee-spec.ts'

export type Swing={start:number,windup:number,duration:number,angle:number,weapon:string,zone:HitZone,
 hp:number,level:number,deck:number,hit:string[],blocked:boolean,weaponDef?:string}

export function startSwing(w:World,id:string,tool:Thing,aim:Point,zone:HitZone='torso'){
 const p=w.players[id],spec=meleeSpecs[definition(tool.definitionId).number-1]
 if(!spec||p.swing||p.cool||p.hp<=0||inAnyVehicle(w,id)||held(w,id))return false
 if(tool.durability<=0){notify(w,id,'Оружие сломано');return false}
 if(p.energy<spec.energy){notify(w,id,'Недостаточно сил для замаха');return false}
 const angle=aim.x||aim.y?Math.atan2(aim.y,aim.x):p.motion.yaw
 const windup=Math.ceil(spec.windup*20),recovery=Math.ceil(spec.recovery*20*(level(p,'melee')>=3?.86:1))
 const duration=windup+2+recovery
 p.energy-=spec.energy;p.rest=0;p.cool=duration;p.motion.yaw=angle
 p.swing={start:w.t,windup,duration,angle,weapon:tool.id,zone,hp:p.hp,level:p.level,deck:p.track?.deck??0,hit:[],blocked:false}
 emit(w,{x:p.x,y:p.y,level:p.level,t:w.t,type:'hit',radius:7})
 return true
}

/** Sweep in small angular steps; the first obstacle ends the arc for this swing. */
export function advanceSwing(w:World,id:string){
 const p=w.players[id],swing=p.swing,s=w.store
 if(!swing||!s)return
 const tool=s.items[swing.weapon],spec=tool&&meleeSpecs[definition(tool.definitionId).number-1]
 if(!tool||!spec||tool.parent!==personal(s,id,'hands').id||p.hp<=0||p.hp<swing.hp||p.wake||
  p.level!==swing.level||(p.track?.deck??0)!==swing.deck||inAnyVehicle(w,id)||held(w,id)){
  delete p.swing;return
 }
 const elapsed=w.t-swing.start
 if(elapsed>=swing.duration){delete p.swing;return}
 if(swing.blocked||elapsed<swing.windup||elapsed>=swing.windup+2)return
 const start=elapsed===swing.windup?-Math.PI/3:0,end=elapsed===swing.windup?0:Math.PI/3
 const nearby=w.mobs.filter(m=>m.hp>0&&dist(m,p)<=spec.reach+.3)
 const pane=reachableVanWindow(w,id),window=pane&&!vanWindowRead(w,pane).open?vanWindowPoint(w,pane):undefined
 const vanLamp=!pane?reachableVanHeadlight(w,id):undefined,vanLampPoint=vanLamp&&vanHeadlightRead(w)[vanLamp.side]>0?vanLamp.point:undefined
 const roadPane=!pane?reachableRoadWindow(w,id,false):undefined,roadGlass=roadPane&&!roadWindowRead(w,roadPane.vehicle,roadPane.slot).open?roadWindowPoint(roadPane.vehicle,roadPane.slot):undefined,front=!pane?reachableRoadFrontGlass(w,id):undefined,frontPoint=front&&roadFrontGlassRead(w,front.vehicle).condition>0?front.point:undefined,rear=!pane?reachableRoadRearGlass(w,id):undefined,rearPoint=rear&&roadRearGlassRead(w,rear.vehicle,rear.slot).condition>0?rear.point:undefined,lamp=!pane?reachableRoadHeadlight(w,id):undefined,lampPoint=lamp&&roadHeadlightRead(w,lamp.vehicle)[lamp.side]>0?lamp.point:undefined
 for(let i=0;i<=12;i++){
  const angle=swing.angle+start+(end-start)*i/12,dx=Math.cos(angle),dy=Math.sin(angle)
  const candidates=nearby.filter(m=>{
   if(m.hp<=0||m.uid&&swing.hit.includes(m.uid))return false
   const x=m.x-p.x,y=m.y-p.y,along=x*dx+y*dy,side=Math.abs(x*dy-y*dx)
   return along>=0&&side<=.3&&along-Math.sqrt(Math.max(0,.09-side*side))<=spec.reach&&visible(w,p,m,false)
  }).sort((a,b)=>dist(p,a)-dist(p,b))
  for(const mob of candidates){
   if(swing.hit.length>=(spec.wide?2:1)||tool.durability<=0)break
   const uid=identifyMob(w,mob)
   if(swing.hit.includes(uid))continue
   const damage=spec.damage*(swing.hit.length?.45:1),zone=swing.hit.length?'torso':swing.zone
   swing.hit.push(uid)
   if(mob.strike?.target===id&&!mob.strike.hit&&w.t-mob.strike.start<12){
    mob.strike=undefined;mob.cool=9
    practice(w,id,{skill:'melee',op:'parry',object:uid,source:'Отражение удара'})
   }
   hitBody(w,mob,damage,zone);wear(s,tool,.8)
   if(mob.hp<=0){releaseStock(w,mob);populationDeath(w,mob);w.mobs=w.mobs.filter(m=>m!==mob)}
   if(mob.remains)followTurned(w)
  }
  if(pane&&window&&!swing.hit.length&&tool.durability>0){
   const x=window.x-p.x,y=window.y-p.y,along=x*dx+y*dy,lateral=Math.abs(x*dy-y*dx)
   if(along>=0&&along<=spec.reach&&lateral<=.32&&damageVanWindow(w,pane,Math.max(12,Math.round(spec.damage*1.65)))){wear(s,tool,1);swing.blocked=true;return}
  }
  if(vanLamp&&vanLampPoint&&!swing.hit.length&&tool.durability>0){
   const x=vanLampPoint.x-p.x,y=vanLampPoint.y-p.y,along=x*dx+y*dy
   if(along>=0&&along<=spec.reach&&Math.abs(x*dy-y*dx)<=.32&&damageVanHeadlight(w,vanLamp.side,Math.max(12,Math.round(spec.damage*1.65)))){wear(s,tool,1);swing.blocked=true;return}
  }
  if((roadGlass||frontPoint||rearPoint||lampPoint)&&!swing.hit.length&&tool.durability>0){
   const contact=(q:typeof roadGlass)=>{if(!q)return Infinity;const x=q.x-p.x,y=q.y-p.y,along=x*dx+y*dy;return along>=0&&along<=spec.reach&&Math.abs(x*dy-y*dx)<=.32?along:Infinity},sideHit=contact(roadGlass),frontHit=contact(frontPoint),rearHit=contact(rearPoint),lampHit=contact(lampPoint),amount=Math.max(12,Math.round(spec.damage*1.65))
   const hit=lamp&&lampHit<Math.min(sideHit,frontHit,rearHit)?damageRoadHeadlight(w,lamp.vehicle,lamp.side,amount):rear&&rearHit<Math.min(sideHit,frontHit)?damageRoadRearGlass(w,rear.vehicle,rear.slot,amount):front&&frontHit<sideHit?damageRoadFrontGlass(w,front.vehicle,amount):roadPane&&Number.isFinite(sideHit)?damageRoadWindow(w,roadPane.vehicle,roadPane.slot,amount):false
   if(hit){wear(s,tool,1);swing.blocked=true;return}
  }
  const tip={x:p.x+dx*spec.reach,y:p.y+dy*spec.reach,level:p.level,track:p.track}
  if(!clear(w,tip)||!visible(w,p,tip,false)){
   if(tool.durability>0)wear(s,tool,1.6)
   swing.blocked=true;return
  }
  if(swing.hit.length>=(spec.wide?2:1)||tool.durability<=0)return
 }
}
