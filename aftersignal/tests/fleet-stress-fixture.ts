import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible,type World} from '../sim.ts'
import {prepareFleet,probeDirection,distance,naturalFleet} from './road-density-fixture.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {followStock,populate} from '../infected/origin.ts'
import {chooseForm} from '../infected/forms.ts'
import {bindScene,planAt,traversable,type Position,type Scene} from '../worldgen/scene.ts'
import {roadHullContains,hullOverlap,roadKinds} from '../worldgen/road-vehicle-state.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {weatherAt,weatherHour,weatherDay} from '../survival/weather.ts'
/** Test-only saved-state setup. All ensuing movement, weather, fire effects,
 * inventory and contact are the real game. No disabled AI, damage, HUD or
 * direct assignment of owners. The same source world is cloned per scale. */
export const fleetRegion='osm-47.141,9.521~map'
export function fleetStorm(w:World){
 // Prefer daylight for the actual gameplay evidence; same weather model as
 // conditions(), no fixture override of precipitation or clock afterwards.
 for(let t=6*weatherHour;t<12*weatherDay;t+=500){
  const s=weatherAt(t,w.region,w.geo!.seed,w.geo!.climateProfile,w.geo!.calendarStart),mins=(1100+t/50)%1440
  if(mins>=480&&mins<=1020&&s.rain>=.75&&t>s.transitionEnd+200&&s.frontEnd-t>3000&&weatherAt(t+2000,w.region,w.geo!.seed,w.geo!.climateProfile,w.geo!.calendarStart).rain>=.65)return t
 }
 throw Error('No actual stable daytime storm found in repeatable OSM district')
}
function openCluster(w:World,scene:Scene,feetCount:number,entrances:readonly Position[]){
 const clearCar=(p:Position)=>!(w.roadVehicles??[]).some(v=>roadHullContains(v,p,.45))&&!hullOverlap({...p,yaw:0},{halfLength:.45,halfWidth:.45},w.sites[1],vanPhysics)
 const exterior=(p:Position)=>clearCar(p)&&clear(w,p)&&!planAt(scene,p)
 const origins=[scene.map.spawn[0],w.sites[1],...scene.map.places.map(s=>s.outside??s)]
 const candidates=origins.flatMap(origin=>[origin,...[12,24,40,64,92,128].flatMap(r=>Array.from({length:8},(_,i)=>({x:origin.x+Math.cos(i*Math.PI/4)*r,y:origin.y+Math.sin(i*Math.PI/4)*r,level:0})))])
 for(const c of candidates){
  // A real safe boarding staging area, not invulnerability: keep the
  // clustered encounters around on-foot survivors and away from every
  // registered driver entrance. The previous mixed cluster downed the van
  // driver during actual client loading before the stress even began.
  if(!exterior(c)||entrances.some(p=>distance(p,c)<35))continue
  const complete=(p:Position)=>exterior(p)&&visible(w,c,p)&&traversable(scene,w,c,p,'walk')
  const feet:Position[]=[]
  for(let dx=-7;dx<=7;dx+=1.3)for(let dy=-7;dy<=7;dy+=1.3){const p={x:c.x+dx,y:c.y+dy,level:0};if(complete(p))feet.push(p)}
  feet.sort((a,b)=>distance(a,c)-distance(b,c));if(feet.length<56)continue
  const mobPoints:Position[]=[]
  for(let dx=-32;dx<=32;dx+=1.6)for(let dy=-32;dy<=32;dy+=1.6){const r=Math.hypot(dx,dy),p={x:c.x+dx,y:c.y+dy,level:0};if(r>=16&&r<=32&&entrances.every(e=>distance(e,p)>=30)&&complete(p))mobPoints.push(p)}
  if(mobPoints.length<120)continue
  mobPoints.sort((a,b)=>Math.atan2(a.y-c.y,a.x-c.x)-Math.atan2(b.y-c.y,b.x-c.x)||distance(a,c)-distance(b,c))
  const foot=feet.slice(0,feetCount),reserved=feet.slice(0,52),fire=feet.slice(52).filter(p=>distance(p,c)>2.0&&distance(p,c)<8&&reserved.every(a=>distance(a,p)>.9))
  const f=fire[0],g=f&&fire.find(p=>distance(p,f)>2.5);if(!f||!g)continue
  return {centre:{x:c.x,y:c.y,level:0},foot,mobPoints:Array.from({length:120},(_,i)=>mobPoints[Math.floor(i*mobPoints.length/120)]),fires:[f,g]}
 }
 throw Error('Natural OSM exterior has no jointly reachable clustered 120-infected scenario')
}
export function makeFleetStress(base:ReturnType<typeof naturalFleet>,ids:readonly string[],armed=true,keyboard=false){
 const {scene}=base,w=structuredClone(base.world);bindScene(w,scene)
 assert.equal(w.region,fleetRegion);assert.deepEqual(w.roadVehicles!.map(v=>v.kind),roadKinds)
 w.store!.seed='rotline-quality-profile-v1';w.t=fleetStorm(w);delete w.settlement.day
 for(const [i,id] of ids.entries()){
  w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i);readyActor(w,id)
  if(armed){grant(w,id,'ranged_01');grant(w,id,'ammo_08')}
 }
 const driverCount=Math.min(12,Math.max(1,ids.length-2)),slots=prepareFleet(w,scene,ids.slice(0,driverCount),roadKinds)
 assert.deepEqual(w.roadVehicles!.map(v=>v.kind),roadKinds,'all actual OSM type slots still fit after fixture preparation')
 if(keyboard)for(const slot of slots.filter(s=>s.id)){
  const road=w.roadVehicles!.find(v=>v.id===slot.vehicle),input=probeDirection(w,scene,road??w.sites[1],road,true)
  assert.ok(input?.key,'native keyboard path '+slot.vehicle);slot.input=input
 }
 const footIds=ids.slice(driverCount),layout=openCluster(w,scene,footIds.length,slots.map(s=>s.point))
 for(const [i,id] of footIds.entries())Object.assign(w.players[id],layout.foot[i])
 const bodies=w.mobs.slice(0,7)
 for(const [i,point] of layout.mobPoints.entries()){
  const body=bodies[i]??({...point,hp:100,cool:0} as World['mobs'][number]);Object.assign(body,point,{hp:100,cool:0})
  if(body.lootRoot)followStock(w,body);else populate(w,body,'resident')
  assert.ok(body.uid);body.form=chooseForm(w.store!.seed,body.uid);body.sight={yaw:Math.atan2(layout.centre.y-body.y,layout.centre.x-body.x),progress:{}};body.heard={...layout.centre,until:w.t+1000,seq:0};bodies[i]=body
 }
 w.mobs=bodies
 w.store!.spots=layout.fires.map(p=>({...p,kind:'fire',until:w.t+3000}))
 return {world:w,scene,slots,driverCount,footIds,layout,storm:weatherAt(w.t,w.region,w.geo!.seed,w.geo!.climateProfile,w.geo!.calendarStart)}
}
