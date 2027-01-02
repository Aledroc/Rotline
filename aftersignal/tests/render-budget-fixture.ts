import assert from 'node:assert/strict'
import {naturalFleet,actualKeys} from './road-density-fixture.ts'
import {makeFleetStress} from './fleet-stress-fixture.ts'
import {clear,visible} from '../sim.ts'
import {livingViewCone,inLivingView} from '../infected/view-cone.ts'
import {followStock} from '../infected/origin.ts'
import {planAt,traversable,type Position} from '../worldgen/scene.ts'
import {moveInScene,ordinaryWalk} from '../worldgen/locomotion.ts'
import {roadHullContains,hullOverlap} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {distance} from '../worldgen/spatial.ts'
/** Test-only prior save built from the existing real twelve-body/storm/120
 * stress fixture. Current native presentation is NOT bypassed: place existing
 * actual physical infected on clear visible forward terrain inside its FOV,
 * with actual body/root IDs retained. No synthetic masks or later mutations. */
export function renderBudgetFixture(ids:[string,string,string]){
 const fixture=makeFleetStress(naturalFleet(),ids,true,false),{world:w,scene,footIds,layout}=fixture,id=footIds[0],p=w.players[id],origin={...layout.centre}
 const exterior=(q:Position)=>clear(w,q)&&!planAt(scene,q)&&!(w.roadVehicles??[]).some(v=>roadHullContains(v,q,.45))&&!hullOverlap({...q,yaw:0},{halfLength:.45,halfWidth:.45},w.sites[1],vanPhysics)
 assert(exterior(origin));Object.assign(p,origin)
 type Fan={dir:typeof actualKeys[number],yaw:number,points:Position[],preflightCount:number,heldPath:number}
 let fan:Fan|undefined
 for(const dir of actualKeys){
  const yaw=Math.atan2(dir.y,dir.x),len=Math.hypot(dir.x,dir.y),cone=livingViewCone(origin,yaw,false),probe:Position={...origin};let path=true
  for(let n=0;n<20;n++){
   moveInScene(scene,w,probe,dir,ordinaryWalk)
   if(!exterior(probe)||layout.fires.some(f=>distance(f,probe)<.9)||distance(probe,origin)>4){path=false;break}
  }
  if(!path||distance(probe,origin)<2.4)continue
  const points:Position[]=[]
  // 1.25m physical body separation, no same-cell pile or excessive squared
  // count. A conservative forward sector and desktop viewport envelope.
  for(let dx=-27;dx<=27;dx+=1.25)for(let dy=-27;dy<=27;dy+=1.25){
   const r=Math.hypot(dx,dy),q={x:origin.x+dx,y:origin.y+dy,level:0}
   if(r<14||r>27||(dx*dir.x+dy*dir.y)/(r*len)<.5||!inLivingView(cone,q))continue
   if(Math.abs((dx+dy)*21)>610||Math.abs((dx-dy)*21/2)>315)continue
   if(exterior(q)&&visible(w,origin,q)&&traversable(scene,w,origin,q,'walk'))points.push(q)
  }
  if(points.length<120)continue
  points.sort((a,b)=>Math.atan2(a.y-origin.y,a.x-origin.x)-Math.atan2(b.y-origin.y,b.x-origin.x)||distance(a,origin)-distance(b,origin))
  fan={dir,yaw,preflightCount:points.length,points:Array.from({length:120},(_,i)=>points[Math.floor(i*points.length/120)]),heldPath:distance(origin,probe)};break
 }
 assert(fan,'actual current mapped ground has 120 separated, visible, reachable forward infected and real movement corridor')
 p.motion.yaw=fan.yaw;p.weaponYaw=fan.yaw;p.aimYaw=fan.yaw
 for(const [i,m] of w.mobs.entries()){
  const q:Position=fan.points[i];assert(q&&m.uid&&m.hp>0)
  Object.assign(m,q);followStock(w,m);m.sight={yaw:Math.atan2(origin.y-m.y,origin.x-m.x),progress:{}};m.heard={...origin,until:w.t+1000,seq:0}
 }
 assert.equal(new Set(w.mobs.map(m=>m.uid)).size,120)
 assert(w.mobs.every(m=>inLivingView(livingViewCone(p,p.motion.yaw,false),m)&&visible(w,p,m)))
 return {...fixture,id,fan,origin}
}
