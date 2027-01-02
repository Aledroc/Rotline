import assert from 'node:assert/strict'
import {continuousMotionFixture} from './continuous-motion-fixture.ts'
import {spawnHero,clear} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {expire} from '../survival/lifecycle.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../worldgen/spatial.ts'
import {moveInScene} from '../worldgen/locomotion.ts'
import {planAt,traversable,type Position} from '../worldgen/scene.ts'

/** Actual mapped floor and route, native lifecycle creates a real loaded
 * remains root from a third saved profile. No direct fixture carrier grant. */
export function dragMotionFixture(ids:[string,string,string]){
 const {world,scene,fixture:walk}=continuousMotionFixture([ids[0],ids[1]])
 const carrier=world.players[ids[0]],speed=.7*(carrier.carry.massG>carrier.carry.comfortG?.85:1),plan=scene.plans.get(walk.plan)!
 // An ordinary .18m server step and a .035m drag step can settle at
 // different points along the same wall. Certify the actual drag-step
 // terminal position, not the faster previous foot fixture endpoint.
 function terminal(start:Position,direction:typeof walk.direction,peer:Position){
  const pos={...start};let stops=0,travel=0
  for(let i=0;i<220;i++){
   const prev={...pos};moveInScene(scene,world,pos,direction,speed);const moved=distance(prev,pos);travel+=moved;stops=moved<1e-8?stops+1:0
   if(pos.track||planAt(scene,pos)?.id!==walk.plan||travel>5.4)return
   if(stops>=6)return travel>=1.35&&distance(pos,start)>1.15?{...walk,start:{...start},wall:{...pos},direction,peer:{...peer},travel}:undefined
  }
 }
 let fixture=terminal(walk.start,walk.direction,walk.peer)
 if(!fixture){
  const directions=[{key:'d',back:'a',x:1,y:1},{key:'a',back:'d',x:-1,y:-1},{key:'w',back:'s',x:-1,y:1},{key:'s',back:'w',x:1,y:-1}]
  scan:for(let y=plan.bounds.bottom+.8;y<plan.bounds.top-.6;y+=.45)for(let x=plan.bounds.left+.8;x<plan.bounds.right-.6;x+=.45){
   const start={x,y,level:0}
   if(planAt(scene,start)?.id!==plan.id||!clear(world,start))continue
   const peer=Array.from({length:8},(_,i)=>({x:x+Math.cos(i*Math.PI/4)*1.25,y:y+Math.sin(i*Math.PI/4)*1.25,level:0})).find(p=>clear(world,p)&&planAt(scene,p)?.id===plan.id&&traversable(scene,world,start,p,'walk'))
   if(!peer)continue
   for(const direction of directions){fixture=terminal(start,direction,peer);if(fixture)break scan}
  }
 }
 assert(fixture,'same actual mapped house has a terminal physical drag-speed wall')
 Object.assign(carrier,fixture.start);Object.assign(world.players[ids[1]],fixture.peer)
 const dead=world.players[ids[2]]=spawnHero(world,'mechanic',2)
 readyActor(world,ids[2])
 Object.assign(dead,{x:(fixture.start.x+fixture.peer.x)/2,y:(fixture.start.y+fixture.peer.y)/2,level:0})
 expire(world,ids[2]);dead.online=false
 const body=world.dead.find(b=>b.record===dead.vital.deceased)!
 assert(body?.root&&body.record&&!body.down&&!body.converted&&!body.carrier&&distance(body,fixture.start)<1.4,'native deceased body and real reach')
 const root=world.store!.roots[body.root],contents=root.contents.slice()
 assert(contents.length>0&&!root.unavailable&&verify(world.store!))
 assert(!world.players[ids[0]].vital.drag)
 return {world,scene,fixture,body,root,contents}
}
