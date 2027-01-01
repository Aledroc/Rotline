import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear,visible,type Mob,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {populate} from '../infected/origin.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {traversable,planAt,type Position,type Scene} from '../worldgen/scene.ts'
import {cellId,distance} from '../worldgen/spatial.ts'
import {weatherAt} from '../survival/weather.ts'
export function shoulder(a:Position,b:Position){const u=axis(a,b);return {...offset(b,leftNormal(u),.22),level:b.level,track:b.track}}
export function actualCoverage(w:World,a:Position,b:Position){return visible(w,a,b,true)?2:visible(w,a,shoulder(a,b),true)?1:0}
/** Test-only selection on an actual imported wall corner. Prefer the mapped
 * detached Vaduz house and the exact geometry previously audited; validate
 * BOTH actual native rays and walkable ground, not a mock wall or fake LOS. */
export function coverFixture(ids:readonly string[]=['p','peer']){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene);w.mobs=[];delete w.settlement.day;let found=false
 for(let t=20000;t<720000;t+=500){const minute=(1100+t/50)%1440;if(minute>590&&minute<920&&[0,500].every(d=>weatherAt(t+d,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart).rain===0)){w.t=t;found=true;break}}assert.ok(found)
 const plan=scene.plans.get('osm/way/1056616220@0/0/0')!;assert.ok(plan);const corner=plan.shape[0].find(([x,y])=>Math.abs(x-1803.91)<.1&&Math.abs(y-173.45)<.1)!;assert.ok(corner)
 const tryAt=(vertex:number[],n:number,back:number,shift:number)=>{
  const u={x:Math.cos(n*Math.PI/16),y:Math.sin(n*Math.PI/16)},side=leftNormal(u),at={...offset(offset({x:vertex[0],y:vertex[1]},u,-back),side,shift),level:0},atDist=(d:number)=>({...offset(at,u,d),level:0}),far=atDist(18),near=atDist(13),crouchNear=atDist(9.5),nightPartial=atDist(6),full={...offset(far,side,.55),level:0},nightFull={...offset(nightPartial,side,.55),level:0}
  if(![at,far,near,crouchNear,nightPartial,full,nightFull].every(q=>clear(w,q)&&!planAt(scene,q)))return
  if(![far,near,crouchNear,nightPartial].every(q=>actualCoverage(w,at,q)===1)||actualCoverage(w,at,full)!==2||actualCoverage(w,at,nightFull)!==2||!traversable(scene,w,far,full))return
  // Fully concealed control: use actual same wall toward its solid center,
  // not a fabricated occluder. Pick an accessible opposite ground point.
  const hidden=[-.7,-1.2,-1.8,-2.5].map(d=>({...offset(far,side,d),level:0})).find(q=>clear(w,q)&&actualCoverage(w,at,q)===0);if(!hidden)return
  return {at,far,near,crouchNear,nightPartial,full,nightFull,hidden,u,side,corner:vertex}
 }
 let cover=tryAt(corner,9,3.2,-.025)
 if(!cover)outer:for(const vertex of plan.shape[0])for(let n=0;n<32;n++)for(const back of [3.2,4,5])for(const shift of [-.025,-.04,-.055,-.075,.025,.04,.055,.075]){cover=tryAt(vertex,n,back,shift);if(cover)break outer}
 assert.ok(cover,'actual OSM exterior corner native centre/shoulder proof');const at=cover.at
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i?'medic':'mechanic',i);const remote=[30,34,38].flatMap(d=>Array.from({length:8},(_,n)=>({x:at.x+Math.cos(n*Math.PI/4)*d,y:at.y+Math.sin(n*Math.PI/4)*d,level:0}))).find(q=>clear(w,q)&&distance(q,at)>27)
  Object.assign(p,i?remote??cover.far:cover.far,{online:true,track:undefined});readyActor(w,id);if(i)assert.ok(distance(p,at)>27)
 }
 const body:Mob={...at,hp:100,cool:0,form:'ordinary',sight:{yaw:Math.atan2(cover.u.y,cover.u.x),progress:{}}},cell=cellId(at);body.populationGroup=cell;body.populationSlot=0;populate(w,body,'resident');body.form='ordinary';w.mobs=[body];w.population={version:1,groups:{[cell]:{id:cell,cell,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}},last:w.t}
 return {w,world:w,scene,plan,cover,body,ids}
}
