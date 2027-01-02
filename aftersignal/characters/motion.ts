import {towLeader} from '../worldgen/tow-state.ts'
import {emit} from '../sound/events.ts'
import type {World} from '../sim.ts'
import {roadSeat} from '../worldgen/road-vehicle-state.ts'
import type {GripTerrain} from '../worldgen/vehicle-traction.ts'
import {burnVanFuel} from '../worldgen/van-resources.ts'
import {accumulateWheelWear} from '../worldgen/van-wheels.ts'
import {parkVan} from '../worldgen/van-control.ts'
import {distance} from '../worldgen/spatial.ts'
import {landmark} from './work.ts'
import {level,practice,stepNoise,talent} from './growth.ts'

/** Stride phase is advanced from measured displacement, so it stops against a wall. */
export function trackProgress(w:World,id:string,x:number,y:number,car:boolean,sprint:boolean,slow:boolean,vanFuelTerrain?:GripTerrain){
 const p=w.players[id],m=p.motion,b=p.book
 const dx=p.x-x,dy=p.y-y,meters=Math.hypot(dx,dy)
 if(car){
  b.vehicle+=meters
  if(roadSeat(w,id)){m.pace=0;m.crouch=0;return}
  const s=w.store
  if(s&&meters){
   const load=p.carry.massG>p.carry.comfortG?level(p,'driving')>=7?1.1:1.4:1
   const towing=(w.geo?towLeader(w,'van'):s.van.tow)?talent(p,'mechanics',8,1)?1.05:1.2:1
   const wear=meters/1000*load*towing
   const maintained=s.van.service>0
   s.van.service=Math.max(0,s.van.service-wear)
   accumulateWheelWear(s,wear*(maintained?.6:1)*(talent(p,'mechanics',6,1)?.7:1))
  }
  if(!burnVanFuel(w,meters,20,vanFuelTerrain))parkVan(w)
  m.pace=0;m.crouch=0
  return
 }
 m.crouch=Math.max(0,Math.min(1,m.crouch+(slow||m.quiet?1:-1)*.05/.28))
 m.pace=meters*20
 if(!meters)return
 if(!p.aiming)m.yaw=Math.atan2(dy,dx)
 m.distance+=meters
 const stride=sprint?2.3:m.quiet||slow?1.008:meters>.135?1.904:1.386
 const oldStep=Math.floor(m.step*2)
 m.step=(m.step+meters/stride)%1
 const loaded=p.carry.massG>p.carry.comfortG*.5||p.carry.cart||w.campaign.carrier===id||p.bag.clinic_12>0
 if(oldStep!==Math.floor(m.step*2)){
  const noise=stepNoise(p,sprint,m.crouch>.5,!!loaded)
  emit(w,{x:p.x,y:p.y,level:p.level,track:p.track,type:'step',t:w.t,radius:noise})
 }
 if(!loaded){
  delete b.walkFrom;b.distance=0;return
 }
 b.walkFrom??={x,y}
 b.distance+=meters
 if(b.distance<80||distance(b.walkFrom,p)<40)return
 practice(w,id,{skill:'endurance',op:'travel',object:landmark(p,80),source:'Маршрут с грузом'})
 b.walkFrom={x:p.x,y:p.y}
}
