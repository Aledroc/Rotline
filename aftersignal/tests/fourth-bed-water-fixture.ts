import assert from 'node:assert/strict'
import {fourthBedWorld} from './fourth-bed-fixture.ts'
import {advanceFourthBed,rescueAt,nearFourthBed,rescueSpeed} from '../community/fourth-bed.ts'
import {roomOptions,useRoom,exactIntentOf} from '../interiors/actions.ts'
import {traversable,planAt,isOpen,setOpen,localWalls,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {clear,type World} from '../sim.ts'
import {owned,updateCarry} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'

const act=(w:World,id:string,op:string)=>{const a=roomOptions(w,id).find(x=>x.op===op);assert.ok(a&&!a.reason,op+': '+a?.reason);assert.ok(useRoom(w,id,exactIntentOf(a)));return a}
/** Existing native fourth-bed story physically settled during isolated
 * prior save preparation. Same original validated route and NPC steps,
 * not a new resident or a fabricated settled state. */
export function settledWaterFixture(ids:readonly [string,string]){
 const [owner,peer]=ids,f=fourthBedWorld(ids),{w,scene,npc,actor,home,board,door,inside,inner,approachPath}=f
 const original={x:npc.x,y:npc.y,level:0},last={...original};let travel=0
 const step=()=>{w.t++;advanceFourthBed(w);const d=distance(last,npc);travel+=d;assert.ok(d<=rescueSpeed/20+1e-6&&traversable(scene,w,last,npc,'walk'),'native NPC real path');Object.assign(last,npc)}
 act(w,owner,'fourth-talk');act(w,owner,'fourth-follow')
 const lead=(points:Position[])=>{for(const end of points){for(let i=0;i<10000&&distance(actor,end)>.025;i++){
  const d=distance(actor,end),n=Math.min(d,.06),q={x:actor.x+(end.x-actor.x)*n/d,y:actor.y+(end.y-actor.y)*n/d,level:0}
  if(distance(actor,npc)<2.8){
   if(!traversable(scene,w,actor,q,'walk')){
    const gate=localWalls(w,actor,1.1).find(e=>e.kind==='door'&&!isOpen(w,e,scene)&&(!e.key||w.geo?.changes[e.id]?.unlocked)&&traversable(scene,w,actor,q,'walk',e.id))
    assert.ok(gate,'existing actual escort route barrier');setOpen(w,gate,true)
   }
   assert.ok(traversable(scene,w,actor,q,'walk'));Object.assign(actor,q)
  }step()
 }assert.ok(distance(actor,end)<.03);for(let i=0;i<80&&distance(actor,npc)>1.65;i++)step()}}
 lead([...approachPath.slice(1).map(q=>({...q,level:0})),inside,...inner.slice(1)])
 assert.ok(planAt(scene,npc)?.id===home.id&&isOpen(w,door,scene))
 if(distance(actor,npc)>1.3){const d=distance(actor,npc);lead([{x:npc.x+(actor.x-npc.x)*1.25/d,y:npc.y+(actor.y-npc.y)*1.25/d,level:0}])}
 assert.ok(nearFourthBed(w,owner));act(w,owner,'fourth-bed');assert.equal(npc.phase,'to-bed')
 for(let n=0;n<1600&&npc.phase==='to-bed';n++)step()
 assert.equal(npc.phase,'settled');assert.ok(npc.target&&npc.target.bed!==w.store!.baseClaims![board.id].bed&&distance(npc,npc.target.stand)<.025&&travel>1)
 const spots=[.85,1.05,1.25].flatMap(radius=>Array.from({length:16},(_,i)=>({x:npc.x+radius*Math.cos(i*Math.PI/8),y:npc.y+radius*Math.sin(i*Math.PI/8),level:0}))).filter(pos=>clear(w,pos)&&planAt(scene,pos)?.id===home.id&&traversable(scene,w,pos,npc,'hand'))
 const aAt=spots[0],bAt=spots.find(q=>distance(q,aAt)>.65);assert.ok(aAt&&bAt,'two actual conversation approaches in home')
 Object.assign(actor,aAt);Object.assign(w.players[peer],bAt);updateCarry(w)
 assert.ok(nearFourthBed(w,owner)&&nearFourthBed(w,peer));const s=w.store!,aWater=owned(s,owner,'drink_01').find(v=>v.fluid?.ml===500)!,bWater=owned(s,peer,'drink_01').find(v=>v.fluid?.ml===500)!
 assert.ok(aWater&&bWater&&aWater.id!==bWater.id&&verify(s));assert.equal(npc.water,undefined)
 console.log('ROTLINE_ACTUAL_WATER_NPC_FIXTURE '+JSON.stringify({plan:home.id,bed:npc.target.bed,board:board.id,door:door.id,travel,ownerAt:aAt,peerAt:bAt,npc:{x:npc.x,y:npc.y,level:npc.level},aWater:aWater.id,bWater:bWater.id}))
 return {...f,owner,peer,aAt,bAt,aWater,bWater,npc}
}
