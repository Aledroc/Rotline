import assert from 'node:assert/strict'
import {district,spawnHero,clear,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {roomOptions} from '../interiors/actions.ts'
import {observedRooms,partitionVisibility} from '../interiors/room-memory.ts'
import {readyActor} from '../inventory/state.ts'
import {planAt,pointOf,traversable,isOpen,type Position,type Plan,type Scene} from '../worldgen/scene.ts'
import {moveInScene,slowWalk} from '../worldgen/locomotion.ts'
import {actualKeys,distance} from './road-density-fixture.ts'
import type {Interior,Partition,Zone} from '../interiors/model.ts'
export const ids=['00000000-0000-4000-8000-000000000855','00000000-0000-4000-8000-000000000856'] as const
export const observed=(w:World,scene:Scene,f:Interior,p:Position)=>observedRooms(w,f,zoneAt(f,p),(to,skip='')=>traversable(scene,w,p,to,'vision',skip))
type Route={plan:Plan,floor:Interior,door:Partition,target:Zone,mid:Position,start:Position,inside:Position,peer:Position,key:string,back:string,hidden:Partition[]}
/** Same actual earlier verified mapped V10 houses and actual internal
 * door. Preflight only the prior save and swept two-way input route. */
export function roomMemoryFixture(){
 const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene);world.mobs=[]
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)}
 const p=world.players[ids[0]],other=world.players[ids[1]]
 let result:Route|undefined
 scan:for(const way of ['1056616220','1057614982']){
  const plan=scene.plans.get('osm/way/'+way+'@0/0/0'),floor=floorOf(scene,plan);if(!plan||floor?.architecture!==10)continue
  for(const door of floor.walls){
   if(door.kind!=='door'||door.key||isOpen(world,door)||!door.links)continue
   const target=floor.zones.find(z=>z.id===door.room);if(!target||target.open||target.kind==='hall')continue
   const mid={...pointOf(door),level:0}
   for(const input of actualKeys){
    const len=Math.hypot(input.x,input.y),dx=input.x/len,dy=input.y/len,start={x:mid.x-dx*.86,y:mid.y-dy*.86,level:0},inside={x:mid.x+dx*.86,y:mid.y+dy*.86,level:0}
    if(planAt(scene,start)!==plan||planAt(scene,inside)!==plan||zoneAt(floor,inside).id!==target.id||zoneAt(floor,start).id===target.id||!clear(world,start)||!clear(world,inside)||!traversable(scene,world,start,inside,'unlocked'))continue
    const seen=observed(world,scene,floor,start);if(seen.has(target.id))continue
    const known=new Set([...seen,target.id]),hidden=floor.walls.filter(e=>!e.facadeJamb&&partitionVisibility(floor,e,seen,seen)==='unknown'&&partitionVisibility(floor,e,seen,known)==='remembered')
    if(!hidden.length)continue
    Object.assign(p,start,{track:undefined});if(!roomOptions(world,ids[0]).some(o=>o.subject===door.id&&o.op==='open'&&!o.reason))continue
    const peer=[1,-1].map(s=>({x:start.x+s*dy*.8,y:start.y-s*dx*.8,level:0})).find(o=>planAt(scene,o)===plan&&clear(world,o)&&zoneAt(floor,o).id===zoneAt(floor,start).id&&!observed(world,scene,floor,o).has(target.id));if(!peer)continue
    const changes=world.geo!.changes,old=changes[door.id];changes[door.id]={...old,open:true}
    const probe={...start},back=actualKeys.find(k=>k.x===-input.x&&k.y===-input.y)!
    let crossed=false,returned=false
    try{for(let i=0;i<80;i++){moveInScene(scene,world,probe,input,slowWalk);if(zoneAt(floor,probe).id===target.id&&distance(probe,mid)>.65){crossed=true;break}}
     const exit={...probe};for(let i=0;crossed&&i<80;i++){moveInScene(scene,world,exit,back,slowWalk);if(zoneAt(floor,exit).id===zoneAt(floor,start).id&&distance(exit,mid)>.65){returned=true;break}}
    }finally{if(old)changes[door.id]=old;else delete changes[door.id]}
    if(!crossed||!returned)continue
    result={plan,floor,door,target,mid,start,inside:{...probe},peer,key:input.key,back:back.key,hidden};break scan
   }
  }
 }
 assert(result,'actual mapped V10 closed private room with genuine unseen wall and safe native door route');Object.assign(p,result.start,{track:undefined});Object.assign(other,result.peer,{track:undefined});assert(!isOpen(world,result.door))
 return {world,scene,route:result}
}
