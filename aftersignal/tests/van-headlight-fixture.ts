import assert from 'node:assert/strict'
import {district,spawnHero,clear,interaction,visible,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {buildScene} from '../worldgen/loader.ts'
import {carFits,traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {roadBlocksVan} from '../worldgen/road-control.ts'
import {vanExitPoint} from '../worldgen/van-control.ts'
import {vanHeadlightPoint} from '../worldgen/van-headlights.ts'
import {reachableVanHeadlight} from '../inventory/van-headlight-service.ts'
import {vanLockReach} from '../inventory/van-lock.ts'
export function vanLightRoute(w:World,scene:Scene,id:string,peer:string){
 const van=w.sites[1],p=w.players[id],q=w.players[peer];w.fixed=true;w.mobs=[];w.t=15000
 w.settlement.day={rain:0,tempC:20,windX:0,windY:0};w.store!.van.fuel=8000
 const b=w.store!.items[w.store!.equipment.auto_01];b.charge=80;b.durability=100
 const candidates:{x:number,y:number,level:number}[]=[]
 for(let dx=-9;dx<=9;dx+=3)for(let dy=-9;dy<=9;dy+=3)candidates.push({x:van.x+dx,y:van.y+dy,level:0})
 for(let y=961;y<984;y+=1.5)for(let x=998;x<1028;x+=1.5)candidates.push({x,y,level:0})
 for(const start of candidates){
  const at=(x:number,y:number):Position=>({x:start.x+x,y:start.y+y,level:0})
  if(!carFits(scene,start,{x:1,y:0})||roadBlocksVan(w,{...start,yaw:0,speed:0}))continue
  Object.assign(van,start,{yaw:0,speed:0,track:undefined})
  const handle=at(.65,1.56),corner=at(3.08,1.65),left=at(3.08,.75),right=at(3.08,-.75),peerPoint=at(-3.3,2.4)
  Object.assign(p,handle,{track:undefined});Object.assign(q,peerPoint,{track:undefined})
  const path=[handle,corner,left,right]
  if(![...path,peerPoint,at(8,0)].every(q=>clear(w,q))||!path.slice(1).every((q,i)=>traversable(scene,w,path[i],q,'walk'))||!visible(w,vanHeadlightPoint(van,'left'),at(8,0),false)||!visible(w,vanHeadlightPoint(van,'right'),at(8,0),false))continue
  if(vanLockReach(w,id)!=='left'||interaction(w,id)?.label!=='Сесть за руль')continue
  w.driver=id;const exit=vanExitPoint(w,id);w.driver=''
  if(!exit||!traversable(scene,w,exit,handle,'walk'))continue
  Object.assign(p,left);const a=reachableVanHeadlight(w,id);Object.assign(p,right);const d=reachableVanHeadlight(w,id)
  if(a?.side!=='left'||d?.side!=='right')continue
  Object.assign(p,handle)
  return {handle,corner,left,right,peerPoint,exit}
 }
 assert.fail('Original van real accessible night handle and both nose lamp route')
}
export function vanHeadlightFixture(ids:readonly [string,string]){
 const scene=buildScene('training'),world=district('training',scene)
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i?'medic':'mechanic',i);readyActor(world,id)}
 return {world,scene,...vanLightRoute(world,scene,ids[0],ids[1])}
}
