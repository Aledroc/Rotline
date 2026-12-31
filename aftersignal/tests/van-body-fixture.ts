import assert from 'node:assert/strict'
import {clear,interaction,type World} from '../sim.ts'
import {carFits,carObstruction,type Scene} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
/** Real geography and existing walls/pumps, not a mocked guard or extra wall.
 * Straight D direction, enough run-up to hit at driving speed, then space
 * to reverse and reach the front for service. */
export function bodyFixture(w:World,scene:Scene,id:string){
 const p=w.players[id],van=w.sites[1],u=Math.SQRT1_2,yaw=Math.PI/4,dir={x:u,y:u},origin={x:van.x,y:van.y}
 const at=(start:{x:number,y:number},d:number,side=0)=>({x:start.x+(d-side)*u,y:start.y+(d+side)*u,level:0})
 for(let y=origin.y-62;y<=origin.y+62;y+=3)for(let x=origin.x-62;x<=origin.x+62;x+=3){
  const start={x,y,level:0}
  if(!carFits(scene,start,dir)||!clear(w,at(start,0,1.55)))continue
  let hit=0,last=start
  for(let d=.25;d<30;d+=.25){
   const next=at(start,d)
   if(nextSurface(scene,w,last,next,true)!==undefined)break
   const type=carObstruction(scene,next,dir)
   if(type){if(type==='solid')hit=d;break}
   last=next
  }
  if(hit<12||hit>26)continue
  if(!clear(w,at(start,hit-4,1.55))||!clear(w,at(start,hit-1.8,1.55))||!clear(w,at(start,hit-3)))continue
  Object.assign(van,start,{speed:0,yaw,track:undefined})
  Object.assign(p,at(start,0,1.55),{track:undefined})
  if(interaction(w,id)?.label!=='Сесть за руль')continue
  return {start,at:(d:number,side=0)=>at(start,d,side),dir,yaw,hit}
 }
 assert.fail('No actual solid drive-up and repair approach in training geometry')
}
