import assert from 'node:assert/strict'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {nearbyFixtures,roomOptions} from '../interiors/actions.ts'
import {readyActor} from '../inventory/state.ts'
import {planAt,traversable,type Position} from '../worldgen/scene.ts'
import {moveInScene,slowWalk} from '../worldgen/locomotion.ts'
import {distance} from '../worldgen/spatial.ts'
import type {Fixture} from '../interiors/model.ts'
/** Prepared prior save only. Actual bundled OSM building, actual reciprocal
 * staircase and open approach; nothing changes after the browser enters. */
export function stairMotionFixture(ids:[string,string]){
 const region='osm-47.141,9.521~map',scene=buildScene(region),world=district(region,scene);world.mobs=[]
 const p=world.players[ids[0]]=spawnHero(world,'medic',0),q=world.players[ids[1]]=spawnHero(world,'mechanic',1)
 for(const id of ids)readyActor(world,id)
 const plans=scene.map.plans.filter(v=>v.level===0&&(v.id==='osm/way/1057614982@0/0/0'||v.uses.some(u=>u.kind==='hospital'&&u.source!=='building')))
 const dirs=[{key:'d',x:1,y:1},{key:'a',x:-1,y:-1},{key:'w',x:-1,y:1},{key:'s',x:1,y:-1}]
 type Route={start:Position,peer:Position,dir:typeof dirs[number],ground:Fixture,upper:Fixture,approachMeters:number}
 let route:Route|undefined
 for(const plan of plans){
  const floor=floorOf(scene,plan)
  if(!floor)continue
  for(const ground of floor.fixtures.filter(v=>v.kind==='steps'&&(v.link?.length??0)>1)){
   const other=scene.map.plans.find(v=>ground.link!.includes(v.id)&&v.level===1)
   if(!other)continue
   const upper=floorOf(scene,other)?.fixtures.find(v=>v.link?.includes(ground.owner)&&distance(v.stand,ground.stand)<.01)
   if(!upper||!clear(world,upper.stand))continue
   Object.assign(p,upper.stand)
   if(!roomOptions(world,ids[0]).some(v=>v.subject===upper.id&&v.op==='down'&&!v.reason))continue
   const peer=Array.from({length:16},(_,i)=>({x:ground.stand.x+Math.cos(i*Math.PI/8)*1.25,y:ground.stand.y+Math.sin(i*Math.PI/8)*1.25,level:0})).find(v=>planAt(scene,v)?.id===plan.id&&clear(world,v)&&traversable(scene,world,v,ground.stand,'walk'))
   if(!peer)continue
   for(const dir of dirs){
    const len=Math.hypot(dir.x,dir.y),start:Position={x:ground.stand.x-dir.x/len*.4,y:ground.stand.y-dir.y/len*.4,level:0}
    if(planAt(scene,start)?.id!==plan.id||!clear(world,start))continue
    const probe={...start};let good=true
    // Actual shared movement along the intended 310ms held-menu approach;
    // allow enough margin for eight extra real native frames, not a fake path.
    for(let i=0;i<13;i++){
     Object.assign(p,probe)
     if(distance(p,ground.stand)>.95||!nearbyFixtures(world,p).some(v=>v.id===ground.id)||!roomOptions(world,ids[0]).some(v=>v.subject===ground.id&&v.op==='up'&&!v.reason)){good=false;break}
     moveInScene(scene,world,probe,dir,slowWalk)
    }
    if(!good||distance(start,probe)<.32)continue
    route={start,peer,dir,ground,upper,approachMeters:distance(start,probe)};break
   }
   if(route)break
  }
  if(route)break
 }
 assert(route,'actual accessible reciprocal ground and upper staircase plus genuine held-input approach')
 Object.assign(p,route.start);Object.assign(q,route.peer)
 assert(p.online&&q.online&&roomOptions(world,ids[0]).some(v=>v.subject===route.ground.id&&v.op==='up'&&!v.reason))
 return {world,scene,route}
}
