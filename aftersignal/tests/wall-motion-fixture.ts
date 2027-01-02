import assert from 'node:assert/strict'
import {district,spawnHero,clear,interaction} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {roomOptions} from '../interiors/actions.ts'
import {readyActor} from '../inventory/state.ts'
import {planAt,pointOf,traversable,isOpen,type Position,type Piece,type Plan} from '../worldgen/scene.ts'
import {moveInScene,slowWalk} from '../worldgen/locomotion.ts'
import {actualKeys,distance} from './road-density-fixture.ts'
export const ids=['00000000-0000-4000-8000-000000000845','00000000-0000-4000-8000-000000000846'] as const
/** Real current bundled map: select a physical unlocked exterior door
 * which the true slow-movement kernel can cross both ways. Only a prior
 * save is prepared; actual native E changes the original door after entry. */
export function wallMotionFixture(){
 const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene);world.mobs=[]
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)}
 const p=world.players[ids[0]],other=world.players[ids[1]]
 let found:{plan:Plan,door:Piece,start:Position,inside:Position,peer:Position,key:string,back:string,mid:Position}|undefined
 scan:for(const plan of scene.map.plans.filter(p=>p.level===0&&p.usable&&!!p.entry&&p.kind!=='abandoned').sort((a,b)=>distance(a.anchor,scene.map.spawn[0])-distance(b.anchor,scene.map.spawn[0])).slice(0,100)){
  const floor=floorOf(scene,plan);if(!floor)continue
  const door=plan.walls.find(s=>s.id===plan.entry&&s.kind==='door');if(!door||isOpen(world,door))continue
  const mid={...pointOf(door),level:0}
  for(const input of actualKeys){
   const n=Math.hypot(input.x,input.y),d={x:input.x/n,y:input.y/n},start={x:mid.x-d.x*.8,y:mid.y-d.y*.8,level:0},inside={x:mid.x+d.x*.8,y:mid.y+d.y*.8,level:0}
   if(planAt(scene,start)||planAt(scene,inside)!==plan||!clear(world,start)||!clear(world,inside)||!traversable(scene,world,start,inside,'unlocked'))continue
   Object.assign(p,start,{track:undefined});if(!roomOptions(world,ids[0]).some(o=>o.subject===door.id&&o.op==='open'&&!o.reason)||!interaction(world,ids[0])?.label.includes('Открыть'))continue
   const peer=[1,-1].map(s=>({x:start.x+s*d.y*1.35,y:start.y-s*d.x*1.35,level:0})).find(o=>!planAt(scene,o)&&clear(world,o)&&traversable(scene,world,start,o,'walk'));if(!peer)continue
   // Disposable actual open-state route preflight only. Restore every byte
   // of the original closed saved receipt before returning the fixture.
   const changes=world.geo!.changes,old=changes[door.id];changes[door.id]={...old,open:true}
   const probe={...start},back=actualKeys.find(k=>k.x===-input.x&&k.y===-input.y)!
   let crossed=false,returned=false
   try{for(let i=0;i<80;i++){moveInScene(scene,world,probe,input,slowWalk);if(planAt(scene,probe)===plan&&distance(probe,mid)>.65){crossed=true;break}}
    const exit={...probe};for(let i=0;crossed&&i<80;i++){moveInScene(scene,world,exit,back,slowWalk);if(!planAt(scene,exit)&&distance(exit,mid)>.65){returned=true;break}}
   }finally{if(old)changes[door.id]=old;else delete changes[door.id]}
   if(!crossed||!returned)continue
   found={plan,door,start,inside:{...probe},peer,key:input.key,back:back.key,mid};break scan
  }
 }
 assert(found,'actual existing accessible unlocked exterior door and true two-way foot route');Object.assign(p,found.start,{track:undefined});Object.assign(other,found.peer,{track:undefined});assert(!isOpen(world,found.door));return {world,scene,route:found}
}
