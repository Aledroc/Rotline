import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {readyActor} from '../inventory/state.ts'
import {cellId} from '../worldgen/spatial.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'
import {traversable} from '../worldgen/scene.ts'

/** Real training district, ordinary same-floor sound in an open space. Two
 * independent persisted members of one existing population group. The observer
 * is outside daytime mob detection range and receives normal game snapshots. */
export function heardSearchFixture(id='observer'){
 const scene=buildScene('training'),world=district('training',scene),p=world.players[id]=spawnHero(world,'mechanic')
 Object.assign(p,{x:930,y:910,level:0,online:true});readyActor(world,id)
 const source={x:959,y:910,level:0},bodies:Mob[]=[{x:955,y:910,level:0,hp:100,cool:0},{x:955,y:911.15,level:0,hp:100,cool:0}]
 const cell=cellId(bodies[0]);world.mobs=bodies
 for(const [i,body] of bodies.entries()){
  body.populationGroup=cell;body.populationSlot=i;populate(world,body,'resident');body.form='ordinary';body.sight={yaw:0,progress:{}}
  assert.equal(cellId(body),cell);assert.ok(clear(world,body)&&traversable(scene,world,body,source))
 }
 world.population={version:1,groups:{[cell]:{id:cell,cell,kind:'residential',budget:2,pending:[],dormant:[],dead:[],heading:0,fatigue:0}},last:0}
 emit(world,{...source,type:'noise',radius:28,t:world.t})
 for(const body of bodies){const arrival=hear(world,world.events[0],body,true);assert.deepEqual([arrival?.x,arrival?.y,arrival?.gate],[source.x,source.y,undefined])}
 return {scene,world,p,id,source,bodies,seq:world.events[0].seq,cell}
}
