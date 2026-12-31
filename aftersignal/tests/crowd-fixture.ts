import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear,dist,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {readyActor} from '../inventory/state.ts'
import {cellId} from '../worldgen/spatial.ts'
import {emit} from '../sound/events.ts'
import {traversable} from '../worldgen/scene.ts'

/** Same seeded direct cue and ordinary speed for each real persistent body;
 * intentionally compressed initial positions reproduce the stacked-sprite bug. */
export function crowdFixture(id='observer'){
 const scene=buildScene('training'),world=district('training',scene),p=world.players[id]=spawnHero(world,'mechanic')
 Object.assign(p,{x:930,y:910,level:0,online:true});readyActor(world,id)
 const source={x:959,y:910,level:0},bodies:Mob[]=Array.from({length:12},(_,i)=>({x:952.1+(i%3)*.015,y:910+(i%4)*.015,level:0,hp:100,cool:0}))
 const cell=cellId(bodies[0]);world.mobs=bodies
 for(const [i,body] of bodies.entries()){
  body.populationGroup=cell;body.populationSlot=i;populate(world,body,i%3===0?'shopper':'resident');body.form='ordinary';body.sight={yaw:0,progress:{}}
  assert.equal(cellId(body),cell);assert.ok(clear(world,body)&&traversable(scene,world,body,source))
 }
 world.population={version:1,groups:{[cell]:{id:cell,cell,kind:'residential',budget:bodies.length,pending:[],dormant:[],dead:[],heading:0,fatigue:0}},last:0}
 emit(world,{...source,type:'noise',radius:28,t:world.t})
 return {scene,world,p,id,source,bodies,seq:world.events[0].seq,cell}
}
/** Only a proof metric, not a gameplay pairwise query. */
export function crowdMetrics(bodies:readonly Mob[]){
 let close=0,min=Infinity
 for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
  const distance=dist(bodies[i],bodies[j]);min=Math.min(min,distance);if(distance<.22)close++
 }
 return {close,min,spread:Math.max(...bodies.map(m=>m.y))-Math.min(...bodies.map(m=>m.y)),left:Math.min(...bodies.map(m=>m.x))}
}
