import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {blocking,localWalls,planAt,traversable,type Position} from '../worldgen/scene.ts'
import {floorOf} from '../interiors/layout.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {solarAt} from '../worldgen/solar.ts'
import {conditions} from '../survival/conditions.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {populate} from '../infected/origin.ts'
export const ids=['00000000-0000-4000-8000-000000000885','00000000-0000-4000-8000-000000000886'] as const
/** Exact selected actual native preflight CI53313050711. The source is a
 * prior-game save, not moved actors or fabricated geometry after entry. */
export function backlitWindowFixture(){
 const region='osm-47.141,9.521~map',scene=buildScene(region),world=district(region,scene)
 world.mobs=[];delete world.settlement.day
 const plan=scene.plans.get('osm/way/514861113@0/0/0');assert(plan)
 const floor=floorOf(scene,plan);assert(floor)
 const pane=(floor.facade??plan.walls).find(e=>e.id===plan.id+'~1'&&e.kind==='window'&&Math.abs(e.a.x-974.1411175974886)<.00001);assert(pane&&!blocking(world,pane,'vision',scene))
 const target={x:975.2742870503959,y:726.51185184541,level:0},at={x:1000.0012850728892,y:731.6243921920095,level:0},dir=axis(at,target),side=leftNormal(dir)
 assert(planAt(scene,target)?.id===plan.id&&planAt(scene,at)?.id===plan.id&&clear(world,target)&&clear(world,at)&&visible(world,at,target,true)&&visible(world,target,at,true))
 assert(Math.abs(distance(target,at)-25.25)<.00001&&traversable(scene,world,at,{...offset(at,dir,.8),level:0},'walk'))
 const sky=solarAt(world.t,scene.map.header.lat,world.geo!.calendarStart!);assert(sky.daylight&&sky.altitude>5&&conditions(world).rain<.5)
 const witness=[2.5,3.2,4,4.8].flatMap(d=>[0,.7,-.7,1.3,-1.3].map(q=>({...offset(offset(at,dir,-d),side,q),level:0}))).find(p=>clear(world,p)&&planAt(scene,p)?.id===plan.id&&visible(world,p,at,true)&&distance(p,at)>2)
 assert(witness,'actual same-room witness behind the infected, safe external to close rear cone')
 for(const [i,id] of ids.entries()){
  const p=world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)
  const pos=i?witness:target,d=axis(pos,at),yaw=Math.atan2(d.y,d.x)
  Object.assign(p,pos);p.motion.yaw=yaw;p.aimYaw=p.weaponYaw=yaw
 }
 const windows=localWalls(world,target).filter(e=>e.kind==='window'&&distance(target,e.a)<1.4)
 assert(windows[0]?.id===pane.id,'actual reachable selected curtain pane '+JSON.stringify(windows.map(e=>e.id)))
 const curtain=grant(world,ids[0],'home_03');assert(curtain)
 const mob:Mob={...at,hp:100,cool:0,form:'ordinary',stagger:world.t+300,sight:{yaw:Math.atan2(dir.y,dir.x),progress:{}}}
 populate(world,mob,'resident');mob.form='ordinary';world.mobs=[mob]
 assert(mob.uid&&mob.lootRoot)
 return {world,scene,plan:plan.id,pane,target,at,witness,dir,curtain:curtain.id,mob,sky}
}
