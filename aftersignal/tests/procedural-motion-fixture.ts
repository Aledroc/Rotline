import assert from 'node:assert/strict'
import {district,spawnHero,clear,move,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {ordinaryWalk} from '../worldgen/locomotion.ts'
import {distance} from '../worldgen/spatial.ts'
import type {Position} from '../worldgen/scene.ts'
/** The owner's actual provider-off fallback is the old no-geo procedural
 * district, not a loaded OSM scene. Use only its native saved geometry. */
export function proceduralMotionFixture(id:string){
 const key='52.1,13.2~rural',selected='osm-52.1,13.2~map',world=district(key)
 world.mobs=[]
 const control={x:1,y:1,run:false,slow:false,quiet:false}
 let fixture:{start:Position,wall:Position,control:typeof control,site:string}|undefined
 for(const [i,s] of world.sites.entries()){
  if(i===1||s.open)continue
  const start={x:s.x+1.5,y:s.y+.5,level:0}
  if(!clear(world,start))continue
  let p={...start},stops=0
  for(let n=0;n<65;n++){
   const old={...p};move(world,p,control,ordinaryWalk);stops=distance(old,p)<1e-8?stops+1:0
   if(stops>=5)break
  }
  if(stops===5&&distance(p,start)>5.5&&distance(p,start)<8){fixture={start,wall:p,control,site:s.id};break}
 }
 assert(fixture,'native procedural interior has a clear diagonal path to its actual closed wall corner')
 const actor=world.players[id]=spawnHero(world,'medic');readyActor(world,id)
 Object.assign(actor,fixture.start,{hp:100,water:100,food:100,energy:100,alertness:100})
 assert.equal(world.geo,undefined)
 return {world,selected,fixture}
}
