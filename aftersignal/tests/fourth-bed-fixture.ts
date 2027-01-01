import assert from 'node:assert/strict'
import {district,spawnHero,clear,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {interiorPath} from '../interiors/navigation.ts'
import {world as project} from '../interiors/geometry.ts'
import {registerBase,inspectBaseFloor,eligibleBeds} from '../inventory/base-claim.ts'
import {findStoragePlacement} from '../inventory/storage.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {rescueAt,prepareFourthBed,rescueCandidateClaim} from '../community/fourth-bed.ts'
import {distance} from '../worldgen/spatial.ts'
import {findRoute} from '../worldgen/route.ts'
import {planAt,traversable,pointOf,sceneOf,type Position} from '../worldgen/scene.ts'
import {offset} from '../worldgen/shape.ts'
export function talkSpot(w:World,at:Position,prefer?:Position){const s=sceneOf(w)!,angles=Array.from({length:16},(_,i)=>i*Math.PI/8);if(prefer)angles.sort((a,b)=>distance(offset(at,{x:Math.cos(a),y:Math.sin(a)},1.05),prefer)-distance(offset(at,{x:Math.cos(b),y:Math.sin(b)},1.05),prefer));for(const r of [1.05,1.25,.78])for(const a of angles){const q={...offset(at,{x:Math.cos(a),y:Math.sin(a)},r),level:0};if(planAt(s,q)?.id===planAt(s,at)?.id&&clear(w,q)&&traversable(s,w,q,at,'hand'))return q}throw Error('No actual rescue dialogue approach')}
export function fourthBedWorld(ids:readonly string[]){const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene);w.mobs=[];prepareFourthBed(w);const npc=rescueAt(w);assert.ok(npc,'actual native candidate');for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 const s=w.store!,actor=w.players[ids[0]],home=scene.plans.get(npc.origin)!,f=floorOf(scene,home)!;assert.ok(home);const beds=eligibleBeds(w,scene,f,home);assert.ok(beds.length>=2)
 const candidate=rescueCandidateClaim(w,scene,home);assert.ok(candidate,'actual claim in source residence');const claimAt=candidate.at;Object.assign(actor,claimAt);assert.ok(findStoragePlacement(w,ids[0],'board')?.wall);const fit=inspectBaseFloor(w,ids[0],scene,home);assert.ok(!('error' in fit)&&fit.beds>=2)
 const board=grant(w,ids[0],'home_11');grant(w,ids[0],'tools_01');const claim=registerBase(w,ids[0],board,'main');assert.equal(claim.code,'',claim.code);assert.equal(s.baseClaims![board.id].plan,home.id)
 const exit=candidate.fit.ways[0],door=(f.facade??home.walls).find(e=>e.id===exit.id)!;assert.ok(door?.normal);assert.equal(s.baseClaims![board.id].exit,exit.id);const outside={...exit.outside,level:0},inside={...exit.inside,level:0},access=distance(outside,claimAt)>3?claimAt:candidate.fit.bed.stand,inner=interiorPath(f,inside,access)!;assert.ok(inner&&traversable(scene,w,npc,outside,'unlocked')&&traversable(scene,w,outside,inside,'unlocked')&&inner.every((q,i)=>!i||traversable(scene,w,inner[i-1],q,'unlocked')))
 const at=talkSpot(w,npc,outside),approachPath=findRoute(scene,w,at,outside,'unlocked',.5,2500);assert.ok(approachPath,'actual talk point to verified exit route');Object.assign(actor,at);if(ids[1])Object.assign(w.players[ids[1]],talkSpot(w,npc,{...npc,x:npc.x-(outside.x-npc.x),y:npc.y-(outside.y-npc.y)}));updateCarry(w)
 return {w,s,scene,npc,actor,at,home,f,board,door,outside,inside,access,inner,approachPath,beds}
}
