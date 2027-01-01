import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {partySpawn,partyThreatRadius} from '../network/party-spawn.ts'
import {distance} from '../worldgen/spatial.ts'
import {traversable,type Position} from '../worldgen/scene.ts'
/** Native authored training geometry, not an OSM import. One living infected
 * on the other side of a real wall, so the real AI is not disabled just to
 * make the group-entry safety check reproducible. */
export function partyDangerFixture(host='host'){
 const scene=buildScene('training'),world=district('training',scene),p=spawnHero(world,'mechanic',0)
 world.mobs=[];Object.assign(p,{x:900,y:908,level:0,online:true});world.players[host]=p
 if(!clear(world,p))throw Error('Training friend has no real foot clearance')
 let found:Position|undefined
 for(let y=918;y<=926&&!found;y+=1)for(let x=893;x<=907&&!found;x+=1){
  const q={x,y,level:0},d=distance(p,q);if(d<9||d>15||!clear(world,q)||visible(world,p,q,false))continue
  world.mobs=[{...q,hp:100,cool:0}]
  const next=partySpawn(world,scene,[host]);if(next?.fallback&&next.threatened&&next.distance>5&&distance(next.position,q)>partyThreatRadius+.28&&traversable(scene,world,p,next.position,'walk'))found=q
 }
 if(!found)throw Error('Training map lacks a verified separated danger and reachable reserve')
 world.mobs=[{...found,hp:100,cool:0}]
 return {scene,world,host:p,infected:found}
}
