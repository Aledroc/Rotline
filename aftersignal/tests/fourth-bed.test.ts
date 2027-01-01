import test from 'node:test'
import assert from 'node:assert/strict'
import {fourthBedWorld,talkSpot} from './fourth-bed-fixture.ts'
import {advanceFourthBed,rescueAt,nearFourthBed,rescueBedReserved,rescueSpeed} from '../community/fourth-bed.ts'
import {roomOptions,useRoom,exactIntentOf} from '../interiors/actions.ts'
import {traversable,planAt,isOpen,setOpen,pointOf,localWalls,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {findRoute} from '../worldgen/route.ts'
import {floorOf} from '../interiors/layout.ts'
import {world as project} from '../interiors/geometry.ts'
import {interiorPath} from '../interiors/navigation.ts'
import {residentAt} from '../community/resident.ts'
import {restore} from '../persistence.ts'
import {worldFrame} from '../inventory/public.ts'
import type {World} from '../sim.ts'
const perform=(w:World,id:string,op:string)=>{const a=roomOptions(w,id).find(x=>x.op===op);assert.ok(a&&!a.reason,op+': '+a?.reason);assert.ok(useRoom(w,id,exactIntentOf(a)));return a}
function escort(w:World,id:string,points:Position[]){const r=rescueAt(w)!,p=w.players[id],s=importScene(w),last={x:r.x,y:r.y,level:0};let travel=0,maxStep=0
 const step=()=>{w.t++;advanceFourthBed(w);const d=distance(last,r);maxStep=Math.max(maxStep,d);travel+=d;assert.ok(d<=rescueSpeed/20+1e-6);assert.ok(traversable(s,w,last,r,'walk'),'native NPC step crossed physical barrier');Object.assign(last,r)}
 for(const end of points){for(let i=0;i<10000&&distance(p,end)>.025;i++){
  const d=distance(p,end),n=Math.min(d,.06),q={x:p.x+(end.x-p.x)*n/d,y:p.y+(end.y-p.y)*n/d,level:0};if(distance(p,r)<2.8){if(!traversable(s,w,p,q,'walk')){const walls=localWalls(w,p,1.1),gate=walls.find(e=>e.kind==='door'&&!isOpen(w,e,s)&&(!e.key||w.geo?.changes[e.id]?.unlocked)&&traversable(s,w,p,q,'walk',e.id));assert.ok(gate,'real escort path closed '+JSON.stringify({p:{x:p.x,y:p.y},q,end,plan:planAt(s,p)?.id,walls:walls.map(e=>({id:e.id,kind:e.kind,key:e.key,open:isOpen(w,e,s)}))}));setOpen(w,gate,true)}assert.ok(traversable(s,w,p,q,'walk'));Object.assign(p,q)}step()
 }assert.ok(distance(p,end)<.03,'native fixture route reached');for(let i=0;i<80&&distance(p,r)>1.65;i++)step()}
 return {travel,maxStep,step}
}
import {sceneOf} from '../worldgen/scene.ts'
const importScene=(w:World)=>sceneOf(w)!
function approach(w:World,id:string){const p=w.players[id],r=rescueAt(w)!,s=importScene(w),d=distance(p,r);if(d>1.3){const q={x:r.x+(p.x-r.x)*1.25/d,y:r.y+(p.y-r.y)*1.25/d,level:0};escort(w,id,[q])}assert.ok(nearFourthBed(w,id))}

test('Native OSM found survivor: real continuous escort, paused restart, spare bed verification/restart and actual alternate neighbor relation exactly once',()=>{
 const {w,s,scene,npc,actor,home,board,door,outside,inside,access,inner:homePath,approachPath}=fourthBedWorld(['a','b']);const origin={x:npc.x,y:npc.y},ordinaryBed=s.baseClaims![board.id].bed
 assert.equal(npc.phase,'waiting');assert.equal(npc.found,undefined);assert.equal(JSON.parse(worldFrame(w,'a')).campaign.fourthBed,undefined);assert.ok(JSON.parse(worldFrame(w,'a')).fourthBed)
 perform(w,'a','fourth-talk');const discovered=npc.found;const follow=perform(w,'a','fourth-follow');assert.equal(npc.leader,'a');assert.equal(useRoom(w,'a',exactIntentOf(follow)),false,'stale story action cannot change authority');assert.ok(!roomOptions(w,'b').some(o=>o.op==='fourth-follow'));assert.equal(npc.accepted,w.t)
 // Clone the exact actual found/accepted world once; different valid outcomes
 // are exclusive on each save, never reset a real NPC or duplicate reward.
 const alternative=restore(structuredClone(w),w.region,scene);for(const p of Object.values(alternative.players))p.online=true;assert.equal(rescueAt(alternative)!.phase,'waiting');assert.deepEqual({x:rescueAt(alternative)!.x,y:rescueAt(alternative)!.y},origin);perform(alternative,'a','fourth-follow')
 // The player advances along the actual original exterior and doorway.
 const path=[...approachPath.slice(1).map(q=>({...q,level:0})),inside,...homePath.slice(1)];const result=escort(w,'a',path);assert.ok(result.travel>1&&planAt(scene,npc)?.id===home.id);assert.equal(isOpen(w,door,scene),true);approach(w,'a');perform(w,'a','fourth-bed');assert.equal(npc.phase,'to-bed');assert.notEqual(npc.target!.bed,ordinaryBed);assert.ok(rescueBedReserved(w,npc.target!.bed));const reserved=npc.target!.bed
 for(let n=0;n<1600&&npc.phase==='to-bed';n++)result.step();assert.equal(npc.phase,'settled');assert.ok(distance(npc,npc.target!.stand)<.02);assert.ok(rescueBedReserved(w,reserved));assert.equal(s.market!.relation,0);assert.equal(npc.found,discovered);const restored=restore(structuredClone(w),w.region,scene);assert.equal(rescueAt(restored)!.phase,'settled');assert.equal(rescueAt(restored)!.target!.bed,reserved);assert.ok(rescueBedReserved(restored,reserved));assert.equal(distance(rescueAt(restored)!,npc),0)
 // Actual second resolution to physical workshop resident: actual exterior
 // route and native interior path. No abstract delivery, no fake teleport.
 const alt=alternative,r=rescueAt(alt)!,lev=residentAt(alt);assert.ok(lev,'actual current native workshop resident');const work=scene.plans.get(lev.home)!,f=floorOf(scene,work)!,entry=(f.facade??work.walls).find(e=>e.id===work.entry)!;assert.ok(entry.normal&&work.approach&&work.access);const out={...work.approach,level:0},edgeOutside={x:pointOf(entry).x-entry.normal.x*.82,y:pointOf(entry).y-entry.normal.y*.82,level:0},edgeInside={x:pointOf(entry).x+entry.normal.x*.82,y:pointOf(entry).y+entry.normal.y*.82,level:0},g=talkSpot(alt,lev),outer=findRoute(scene,alt,alt.players.a,out,'unlocked',1,18000);assert.ok(outer,'actual outer path');const inner=interiorPath(f,{...work.access,level:0},g);assert.ok(inner,'actual inner path');const altMove=escort(alt,'a',[...outer.slice(1).map(q=>({...q,level:0})),edgeOutside,edgeInside,{...work.access,level:0},...inner.slice(1)]);approach(alt,'a');assert.ok(distance(alt.players.a,lev)<=1.4&&distance(r,lev)<=2.65);const before=alt.store!.market!.relation;perform(alt,'a','fourth-neighbor');assert.equal(r.phase,'neighbor');assert.equal(alt.store!.market!.relation,before+6);assert.ok(!roomOptions(alt,'a').some(o=>o.op==='fourth-neighbor'));const final=restore(structuredClone(alt),alt.region,scene);assert.ok(rescueAt(final)!.rewarded);assert.equal(final.store!.market!.relation,before+6);assert.equal(distance(rescueAt(final)!,r),0)
 console.log('ROTLINE_ACTUAL_FOURTH_BED '+JSON.stringify({region:w.region,origin:npc.origin,actualBed:reserved,primaryBed:ordinaryBed,homeTravel:result.travel,maxStep:result.maxStep,actualNeighbor:lev.home,neighborTravel:altMove.travel,relation:before+6,exactRestart:true,rewardOnce:true}))
})
