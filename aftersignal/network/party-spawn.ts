import type {World} from '../sim.ts'
import {clear,visible} from '../sim.ts'
import {traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
/** New actor only: choose within five metres of an actual live party friend.
 * Never consume a coordinate/id supplied by joining browser as spawn anchor. */
export function partySpawn(w:World,scene:Scene|undefined,friends:string[]):Position|undefined{
 const occupied=Object.values(w.players).filter(a=>a.online&&!a.vital.deceased)
 for(const id of friends){
  const anchor=w.players[id];if(!anchor?.online||anchor.hp<=0||anchor.vital.deceased||anchor.vital.down||anchor.track||inAnyVehicle(w,id))continue
  const centre={x:anchor.x,y:anchor.y,level:anchor.level??0}
  for(const radius of [.9,1.35,1.8,2.4,3.1,4,5])for(let n=0;n<16;n++){
   const angle=(n+.5)*Math.PI/8,q={x:centre.x+radius*Math.cos(angle),y:centre.y+radius*Math.sin(angle),level:centre.level}
   if(!clear(w,q)||!(scene?traversable(scene,w,centre,q,'walk'):visible(w,centre,q,false)))continue
   if(occupied.some(a=>(a.level??0)===q.level&&Math.hypot(a.x-q.x,a.y-q.y)<.7))continue
   if(w.mobs.some(a=>a.hp>0&&(a.level??0)===q.level&&Math.hypot(a.x-q.x,a.y-q.y)<2.8))continue
   return q
  }
 }
}
