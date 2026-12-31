import {roadBlocksVan} from '../worldgen/road-control.ts'
/** Real geographic training fixture. Find a starting pose where the original
 * van can turn toward the isometric D key, then meets a real oriented wall/hull
 * boundary. No fabricated obstacles or hidden player commands. */
import assert from 'node:assert/strict'
import {clear,interaction,type World} from '../sim.ts'
import {carFits,traversable,type Scene} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {advanceVan,type VanPose} from '../worldgen/van-dynamics.ts'
import {vanExitPoint} from '../worldgen/van-control.ts'
export function vanFixture(w:World,scene:Scene,id:string,other:string){
 const van=w.sites[1],p=w.players[id],q=w.players[other]
 w.fixed=true;w.mobs=[];if(w.store)w.store.items[w.store.equipment.auto_01].charge=80
 const startCandidates:{x:number,y:number,level:number}[]=[]
 for(let y=961;y<984;y+=1.5)for(let x=998;x<1028;x+=1.5)startCandidates.push({x,y,level:0})
 // Include the actual starting parking and nearby open pavement.
 for(let dx=-9;dx<=9;dx+=3)for(let dy=-9;dy<=9;dy+=3)startCandidates.push({x:van.x+dx,y:van.y+dy,level:0})
 for(const start of startCandidates){
  if(!carFits(scene,start,{x:1,y:0})||roadBlocksVan(w,{...start,yaw:0,speed:0}))continue
  let pose:VanPose={...start,yaw:0,speed:0},hit=false,track=false
  const guard=(from:VanPose,to:VanPose)=>{
   const next=nextSurface(scene,w,from,to,true)
   if(next!==undefined||roadBlocksVan(w,to)){track=true;return}
   if(!carFits(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)})){hit=true;return}
   return {level:0}
  }
  for(let n=0;n<24;n++){pose=advanceVan(pose,{x:1,y:1},guard);if(hit||track)break}
  if(hit||track||pose.yaw<.35||pose.speed<1)continue
  const turned={...pose}
  for(let n=0;n<120&&!hit&&!track;n++)pose=advanceVan(pose,{x:1,y:1},guard)
  if(!hit||track||pose.speed!==0||Math.hypot(pose.x-turned.x,pose.y-turned.y)<.2)continue
  const blocked={...pose}
  // The chosen wall must leave an accessible side for an actual E exit.
  Object.assign(van,blocked);w.driver=id
  const exit=vanExitPoint(w,id);w.driver=''
  if(!exit)continue
  Object.assign(p,exit)
  if(interaction(w,id)?.label!=='Сесть за руль')continue
  Object.assign(van,start,{yaw:0,speed:0,track:undefined})
  for(const [dx,dy] of [[0,2.1],[0,-2.1],[-2.9,0],[2.9,0]]){
   Object.assign(p,{x:start.x+dx,y:start.y+dy,level:0,track:undefined})
   if(!clear(w,p)||interaction(w,id)?.label!=='Сесть за руль')continue
   for(const [ux,uy] of [[-4,-3],[4,-4],[-3,4],[4,4]]){
    Object.assign(q,{x:start.x+ux,y:start.y+uy,level:0,track:undefined})
    if(clear(w,q)&&traversable(scene,w,q,q,'walk')&&Math.hypot(q.x-p.x,q.y-p.y)>1.5)return {start,turned,blocked}
   }
  }
 }
 assert.fail('No real parking/turn/wall fixture in training district')
}
