import assert from 'node:assert/strict'
import {district,spawnHero,clear,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {planAt,traversable,type Position} from '../worldgen/scene.ts'
import {moveInScene,ordinaryWalk} from '../worldgen/locomotion.ts'
import {distance} from '../worldgen/spatial.ts'
/** Existing genuinely packaged Vaduz building; choose real safe interior
 * path and real blocking wall with the original movement kernel. No geometry
 * modification or teleported movement during the live game. */
export function continuousMotionFixture(ids:[string,string]){
 const region='osm-47.141,9.521~map',scene=buildScene(region),world=district(region,scene)
 world.mobs=[]
 const directions=[{key:'d',back:'a',x:1,y:1},{key:'a',back:'d',x:-1,y:-1},{key:'w',back:'s',x:-1,y:1},{key:'s',back:'w',x:1,y:-1}]
 const preferred=scene.plans.get('osm/way/1056616220@0/0/0')
 const plans=[...(preferred?[preferred]:[]),...scene.map.plans.filter(p=>p.level===0&&(p.uses.some(u=>u.kind==='home')||['house','residential','apartments'].includes(p.kind))&&p!==preferred).slice(0,20)]
 let fixture:{start:Position,wall:Position,direction:typeof directions[number],plan:string,travel:number,peer:Position}|undefined
 for(const plan of plans){
  scan:for(let y=plan.bounds.bottom+.8;y<plan.bounds.top-.6;y+=.45)for(let x=plan.bounds.left+.8;x<plan.bounds.right-.6;x+=.45){
   const start={x,y,level:0}
   if(planAt(scene,start)?.id!==plan.id||!clear(world,start))continue
   for(const direction of directions){
    const len=Math.hypot(direction.x,direction.y),right={x:direction.x/len,y:direction.y/len}
    const ahead={x:x+right.x*2.35,y:y+right.y*2.35,level:0}
    if(!traversable(scene,world,start,ahead,'walk'))continue
    const peer=Array.from({length:8},(_,i)=>({x:x+Math.cos(i*Math.PI/4)*1.25,y:y+Math.sin(i*Math.PI/4)*1.25,level:0})).find(p=>clear(world,p)&&planAt(scene,p)?.id===plan.id&&traversable(scene,world,start,p,'walk'))
    if(!peer)continue
    const probe:Position={...start};let meters=0,stops=0,inside=true
    for(let i=0;i<42;i++){
     const old={...probe};moveInScene(scene,world,probe,direction,ordinaryWalk);const step=distance(probe,old);meters+=step;stops=step<1e-6?stops+1:0
     if(probe.track||planAt(scene,probe)?.id!==plan.id){inside=false;break}
     if(stops>=5)break
    }
    if(inside&&stops>=5&&meters>=2.35&&meters<=5.4&&distance(start,probe)>1.9){fixture={start,wall:probe,direction,plan:plan.id,travel:meters,peer};break scan}
   }
  }
  if(fixture)break
 }
 assert(fixture,'actual packaged house has a clear native route into a blocking wall')
 for(const [i,id] of ids.entries()){
  const p=world.players[id]=spawnHero(world,'medic',i);readyActor(world,id)
  Object.assign(p,i?fixture.peer:fixture.start,{hp:100,water:100,food:100,energy:100,alertness:100})
 }
 return {world,scene,fixture}
}
