import assert from 'node:assert/strict'
import {district,spawnHero,clear,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {world as project} from '../interiors/geometry.ts'
import {registerBase,inspectBaseFloor,eligibleBeds} from '../inventory/base-claim.ts'
import {findStoragePlacement} from '../inventory/storage.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {rescueAt,prepareFourthBed} from '../community/fourth-bed.ts'
import {distance} from '../worldgen/spatial.ts'
import {planAt,traversable,pointOf,sceneOf,type Position} from '../worldgen/scene.ts'
import {offset} from '../worldgen/shape.ts'
export function talkSpot(w:World,at:Position,prefer?:Position){const s=sceneOf(w)!,angles=Array.from({length:16},(_,i)=>i*Math.PI/8);if(prefer)angles.sort((a,b)=>distance(offset(at,{x:Math.cos(a),y:Math.sin(a)},1.05),prefer)-distance(offset(at,{x:Math.cos(b),y:Math.sin(b)},1.05),prefer));for(const r of [1.05,1.25,.78])for(const a of angles){const q={...offset(at,{x:Math.cos(a),y:Math.sin(a)},r),level:0};if(planAt(s,q)?.id===planAt(s,at)?.id&&clear(w,q)&&traversable(s,w,q,at,'hand'))return q}throw Error('No actual rescue dialogue approach')}
export function fourthBedWorld(ids:readonly string[]){const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene);w.mobs=[];prepareFourthBed(w);const npc=rescueAt(w);assert.ok(npc,'actual native candidate');for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 const s=w.store!,actor=w.players[ids[0]],home=scene.plans.get(npc.origin)!,f=floorOf(scene,home)!;assert.ok(home.access&&home.approach&&home.entry);const beds=eligibleBeds(w,scene,f,home);assert.ok(beds.length>=2)
 const candidates=[...f.fixtures.filter(v=>v.kind!=='cot').map(v=>v.stand),...f.goals.map(g=>project(f.frame,g.local,f.level))];for(let y=f.outline.bounds.bottom+.75;y<f.outline.bounds.top-.5;y+=.75)for(let x=f.outline.bounds.left+.75;x<f.outline.bounds.right-.5;x+=.75)candidates.push(project(f.frame,{x,y},0))
 let claimAt:Position|undefined;for(const q of candidates){if(!clear(w,q)||planAt(scene,q)?.id!==home.id)continue;Object.assign(actor,q);if(!findStoragePlacement(w,ids[0],'board')?.wall)continue;const fit=inspectBaseFloor(w,ids[0],scene,home);if('error' in fit)continue;claimAt=q;break}assert.ok(claimAt,'actual claim in source residence')
 const board=grant(w,ids[0],'home_11');grant(w,ids[0],'tools_01');const claim=registerBase(w,ids[0],board,'main');assert.equal(claim.code,'',claim.code);assert.equal(s.baseClaims![board.id].plan,home.id)
 const door=(f.facade??home.walls).find(e=>e.id===home.entry)!;assert.ok(door?.normal);const outside={...offset(pointOf(door),door.normal,-.82),level:0},inside={...offset(pointOf(door),door.normal,.82),level:0},access={...home.access!,level:0};assert.ok(traversable(scene,w,npc,outside,'unlocked')&&traversable(scene,w,outside,inside,'unlocked')&&traversable(scene,w,inside,access,'unlocked'))
 const at=talkSpot(w,npc,outside);Object.assign(actor,at);if(ids[1])Object.assign(w.players[ids[1]],talkSpot(w,npc,{...npc,x:npc.x-(outside.x-npc.x),y:npc.y-(outside.y-npc.y)}));updateCarry(w)
 return {w,s,scene,npc,actor,at,home,f,board,door,outside,inside,access,beds}
}
