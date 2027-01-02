import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible,type Mob,type Input} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {roomOptions} from '../interiors/actions.ts'
import {isOpen,localWalls,planAt,pointOf,traversable,type Piece,type Position} from '../worldgen/scene.ts'
import {axis,leftNormal,offset,lerp,inShape} from '../worldgen/shape.ts'
import {cellId,distance,interest} from '../worldgen/spatial.ts'
import {readyActor} from '../inventory/state.ts'
import {populate} from '../infected/origin.ts'
import {hear} from '../sound/propagation.ts'
import type {PopulationGroup} from '../infected/population.ts'
export const ids=['00000000-0000-4000-8000-000000000905','00000000-0000-4000-8000-000000000906'] as const
const neutral:Input={x:0,y:0,run:false,slow:false,viewRadius:256,nativeLivingView:true}
/** Genuine packaged existing Vaduz interior, real physical glass action
 * and ordinary interior door reachable from a known dormant body's own side.
 * Prospective acoustic rays only choose the isolated test fixture; no
 * injected heard/goal or synthetic gameplay mutation after actual entry. */
export function dormantDoorFixture(){
 const region='osm-47.141,9.521~map',scene=buildScene(region),world=district(region,scene)
 world.mobs=[];delete world.settlement.day
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)}
 const p=world.players[ids[0]],other=world.players[ids[1]],preferred=['1056616220','1057614982','243055679','1057614987'].map(id=>scene.plans.get('osm/way/'+id+'@0/0/0')).filter(v=>v!==undefined)
 const plans=[...preferred,...scene.map.plans.filter(v=>v.level===0&&v.area>=60&&v.area<=350&&!preferred.includes(v)).slice(0,40)]
 type Chosen={plan:string,door:Piece,pane:Piece,body:Position,near:Position,far:Position,cost:number,loss:number,point:Position}
 let chosen:Chosen|undefined
 const stats={plans:0,doors:0,positions:0,windows:0,actions:0,heard:0}
 for(const plan of plans){
  if(chosen)break
  const floor=floorOf(scene,plan);if(!floor)continue
  stats.plans++
  const panes=(floor.facade??plan.walls).filter(e=>e.kind==='window'&&!e.interior&&!world.geo!.changes[e.id]?.broken)
  scan:for(const door of floor.walls.filter(e=>e.kind==='door'&&e.interior&&!e.heavy&&!e.key&&!isOpen(world,e))){
   if(world.geo!.changes[door.id]?.broken||world.geo!.changes[door.id]?.doorDamage)continue
   stats.doors++
   const q={...pointOf(door),level:0},n=leftNormal(axis(door.a,door.b))
   for(const side of [-1,1])for(const d of [.8,1,1.2]){
    const body={...offset(q,n,side*d),level:0}
    if(!clear(world,body)||planAt(scene,body)?.id!==plan.id||!traversable(scene,world,body,q,'hand',door.id)||!localWalls(world,body,1.6).some(e=>e.id===door.id))continue
    stats.positions++
    for(const pane of panes){
     const m=pointOf(pane),u=leftNormal(axis(pane.a,pane.b)),l=inShape(offset(m,u,.15),plan.shape),r=inShape(offset(m,u,-.15),plan.shape)
     if(l===r||distance(m,q)>14)continue
     const inward=l?u:{x:-u.x,y:-u.y}
     for(const f of [.5,.3,.7])for(const depth of [.85,1.05]){
      const near={...offset(lerp(pane.a,pane.b,f),inward,depth),level:0}
      if(!clear(world,near)||planAt(scene,near)?.id!==plan.id||distance(near,body)>=16||distance(near,body)<2||visible(world,near,body,false)||!traversable(scene,world,near,q,'vision',door.id))continue
      stats.windows++;Object.assign(p,near)
      const actions=roomOptions(world,ids[0]).filter(o=>o.op==='smash'&&!o.reason)
      const action=actions.find(o=>o.subject===pane.id)
      if(!action||actions.length!==1)continue
      stats.actions++
      // A disposable prospective ray at the exact action's physical point,
      // not a real event or written goal. Final preflight uses actual action.
      const candidate=hear(world,{...action.point,t:world.t,type:'glass',radius:32,seq:1},body,true)
      if(!candidate||candidate.gate!==door.id||candidate.nextLevel!==undefined||distance(body,candidate)>1.5)continue
      stats.heard++
      const far=[700,750,650,800].flatMap(d=>Array.from({length:16},(_,i)=>({x:body.x+Math.cos(i*Math.PI/8)*d,y:body.y+Math.sin(i*Math.PI/8)*d,level:0}))).find(v=>clear(world,v)&&!planAt(scene,v)&&distance(v,body)>600&&!interest([v],scene.map.header.bounds,false).active.has(cellId(body)))
      if(!far)continue
      chosen={plan:plan.id,door,pane,body,near,far,cost:candidate.cost,loss:candidate.loss,point:action.point};break scan
     }
    }
   }
  }
 }
 console.log('ROTLINE_Q21_DORMANT_DOOR_SELECTION '+JSON.stringify(stats))
 assert(chosen,'actual native closed ordinary door with reachable real glass action and matching physical acoustic route')
 const {plan,door,pane,body,near,far}=chosen
 Object.assign(p,near);Object.assign(other,far)
 const yaw=Math.atan2(door.a.y-near.y,door.a.x-near.x);p.motion.yaw=yaw;p.aimYaw=p.weaponYaw=yaw
 const mob:Mob={...body,hp:100,cool:0,form:'ordinary',sight:{yaw:Math.atan2(near.y-body.y,near.x-body.x),progress:{}}}
 const cell=cellId(body);mob.populationGroup=cell;mob.populationSlot=0
 populate(world,mob,'resident');mob.form='ordinary'
 const group:PopulationGroup={id:cell,cell,kind:'residential',budget:1,pending:[],dormant:[mob],dead:[],heading:0,fatigue:0}
 world.population={version:1,groups:{[cell]:group},last:0}
 assert(!mob.heard&&!mob.remoteGoal&&mob.uid&&mob.lootRoot&&world.mobs.length===0)
 return {world,scene,group,mob,route:chosen,inputs:new Map(ids.map(id=>[id,{...neutral}]))}
}
