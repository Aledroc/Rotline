import assert from 'node:assert/strict'
import {clear,type World} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {pointOf,traversable,isOpen,type Position,type Scene} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {roomOptions} from '../interiors/actions.ts'
/** Select ordinary native closed doors and genuine walkable sides in the
 * actual generated district. Actors already carry their real materials. */
export function buildingDoors(w:World,scene:Scene,ids:readonly string[],avoid:Position[]=[]){
 const taken=new Set<string>(),positions=[...avoid],choices=scene.map.plans.filter(p=>p.level===0).flatMap(p=>{const f=floorOf(scene,p);return f?[...f.walls,...f.facade??[]].filter(e=>e.kind==='door'):[]})
 return ids.map(id=>{
  const p=w.players[id]
  for(const door of choices){
   if(taken.has(door.id)||isOpen(w,door)||w.geo?.changes[door.id]?.broken)continue
   const mid=pointOf(door),n=leftNormal(axis(door.a,door.b))
   for(const sign of [-1,1])for(const d of [.85,1.05]){
    const at={...offset(mid,n,d*sign),level:0},opposite={...offset(mid,n,-d*sign),level:0}
    if(positions.some(q=>distance(q,at)<2.5)||!clear(w,at)||!clear(w,opposite)||!traversable(scene,w,at,{...mid,level:0},'hand',door.id)||!traversable(scene,w,opposite,{...mid,level:0},'hand',door.id))continue
    Object.assign(p,at)
    const actual=roomOptions(w,id).filter(v=>v.op==='install-door-bolt'&&!v.reason)
    if(actual.length!==1||actual[0].subject!==door.id)continue
    taken.add(door.id);positions.push(at);return {door,at,opposite,mid}
   }
  }
  return assert.fail('No actual unambiguous reachable native closed door '+id)
 })
}
