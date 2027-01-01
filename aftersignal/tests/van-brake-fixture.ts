import {roadBlocksVan} from '../worldgen/road-control.ts'
import assert from 'node:assert/strict'
import {clear,interaction,type World} from '../sim.ts'
import {carFits,type Scene} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
/** Locate a genuine unobstructed diagonal run along the default D direction.
 * Keep 28 m of prior geometry, plus both side and nose approach on foot. */
export function brakeFixture(w:World,scene:Scene,id:string,requirePassenger=false){
 const p=w.players[id],van=w.sites[1],u=Math.SQRT1_2,yaw=Math.PI/4,dir={x:u,y:u}
 const at=(start:{x:number,y:number},d:number,side=0)=>({x:start.x+(d-side)*u,y:start.y+(d+side)*u,level:0})
 const origin={x:van.x,y:van.y}
 for(let y=origin.y-70;y<=origin.y+70;y+=4)for(let x=origin.x-70;x<=origin.x+70;x+=4){
  const start={x,y,level:0}
  if(!carFits(scene,start,dir)||roadBlocksVan(w,{...start,yaw,speed:0}))continue
  let ok=true,last=start
  for(let d=0;d<=28;d+=.5){
   const q=at(start,d)
   if(!carFits(scene,q,dir)||roadBlocksVan(w,{...q,yaw,speed:0})||nextSurface(scene,w,last,q,true)!==undefined||!clear(w,at(start,d,1.55))){ok=false;break}
   last=q
  }
  if(!ok||requirePassenger&&!clear(w,at(start,0,-1.56)))continue
  Object.assign(van,start,{speed:0,yaw,track:undefined});Object.assign(p,at(start,0,1.55),{track:undefined})
  if(interaction(w,id)?.label!=='Сесть за руль')continue
  return {start,at:(d:number,side=0)=>at(start,d,side),dir,yaw}
 }
 assert.fail('No clear real diagonal braking path in training district')
}
