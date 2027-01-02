import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible,type World,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {around,distance,type XY} from '../worldgen/spatial.ts'
import {lerp} from '../worldgen/shape.ts'
import {planAt,onMap,pointOf,change,type Position} from '../worldgen/scene.ts'
import {readyActor} from '../inventory/state.ts'
import {populate} from '../infected/origin.ts'
import {flashlightFixture} from './flashlight-fixture.ts'
import {roomOptions} from '../interiors/actions.ts'
const day=(720-1100+1440)%1440*50
function body(w:World,p:Position){
 // Isolated genuine living ordinary actor and its real loot identity,
 // with an existing saved temporary stagger solely for the short initial
 // observation. No post-entry spawn/teleport, invulnerability or AI edits.
 const m:Mob={...p,hp:100,cool:0,form:'ordinary',stagger:w.t+360};populate(w,m,'resident');m.form='ordinary';w.mobs.push(m);assert.ok(m.uid&&m.lootRoot);return m
}
function face(w:World,id:string,yaw:number){const p=w.players[id];p.motion.yaw=yaw;p.weaponYaw=p.aimYaw=yaw}
export function infectedOpenViewFixture(id:string){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene);assert.equal(scene.map.header.kind,'osm');assert.ok(!scene.map.header.testFixture)
 w.t=day;w.mobs=[];delete w.settlement.day
 const base=w.sites[0].outside!,yaw=Math.PI/4
 let chosen:{origin:Position,front:Position,rear:Position,flank:Position,near:Position,road:string}|undefined
 // Genuine open ground by an actual road, clear native points/physical
 // path and no building footprint or parked car in this local view.
 const roads=scene.map.roads.filter(r=>r.level===0&&r.vehicle&&!r.bridge&&!r.tunnel).sort((a,b)=>distance(lerp(a.a,a.b,.5),base)-distance(lerp(b.a,b.b,.5),base))
 find:for(const r of roads.slice(0,350))for(const t of [.5,.25,.75]){
  const q=lerp(r.a,r.b,t),origin={...q,level:0}
  if(!onMap(scene,q,15)||!clear(w,q)||scene.index.query(around(q,12)).some(v=>v.level===0)||[w.sites[1],...w.roadVehicles??[]].some(v=>distance(v,q)<8))continue
  const at=(d:number,a:number):Position=>({x:q.x+d*Math.cos(yaw+a),y:q.y+d*Math.sin(yaw+a),level:0})
  const front=at(5,0),rear=at(5,Math.PI),flank=at(5,Math.PI/3),near=at(1.3,Math.PI),backStep=at(.5,Math.PI)
  if(![front,rear,flank,near,backStep].every(p=>clear(w,p)&&!planAt(scene,p)&&visible(w,origin,p)))continue
  chosen={origin,front,rear,flank,near,road:r.id};break find
 }
 assert.ok(chosen,'actual real Vaduz open ground with all four clear native living bodies');const p=w.players[id]=spawnHero(w,'mechanic');Object.assign(p,chosen.origin);face(w,id,yaw);readyActor(w,id)
 const front=body(w,chosen.front),rear=body(w,chosen.rear),flank=body(w,chosen.flank),near=body(w,chosen.near)
 console.log('ROTLINE_ACTUAL_INFECTED_OPEN_FIXTURE '+JSON.stringify({region:w.region,road:chosen.road,origin:chosen.origin,yaw,ids:[front.uid,rear.uid,flank.uid,near.uid],distance:[distance(p,front),distance(p,rear),distance(p,flank),distance(p,near)]}))
 return {w,scene,p,yaw,...chosen,front,rear,flank,near}
}
export function infectedWallViewFixture(id:string){
 const f=flashlightFixture([id]),{w,scene,door,yaw}=f,m=pointOf(door),u={x:Math.cos(yaw),y:Math.sin(yaw)}
 w.t=day;w.mobs=[];delete w.settlement.day;let pair:{origin:Position,enemy:Position}|undefined
 for(const a of [.55,.60,.65,.70])for(const b of [.55,.60,.65,.70]){
  const origin={x:m.x-u.x*a,y:m.y-u.y*a,level:0},enemy={x:m.x+u.x*b,y:m.y+u.y*b,level:0}
  if(!clear(w,origin)||!clear(w,enemy)||planAt(scene,origin)?.id!==f.plan||planAt(scene,enemy)?.id!==f.plan||distance(origin,enemy)>1.5||visible(w,origin,enemy))continue
  change(w,door.id,{open:true});const open=visible(w,origin,enemy);change(w,door.id,{open:false});if(open&&!pair)pair={origin,enemy}
 }
 assert.ok(pair,'actual same native closed partition has clear points within 1.5m and opens actual LOS')
 const p=w.players[id];Object.assign(p,pair.origin);face(w,id,Math.atan2(-u.y,-u.x));assert.ok(roomOptions(w,id).some(v=>v.subject===door.id&&v.op==='open'&&!v.reason));const z=body(w,pair.enemy)
 console.log('ROTLINE_ACTUAL_INFECTED_WALL_FIXTURE '+JSON.stringify({region:w.region,plan:f.plan,door:door.id,origin:pair.origin,enemy:pair.enemy,distance:distance(p,z),yaw:p.motion.yaw,uid:z.uid}))
 return {w,scene,p,z,door,...pair,yaw:p.motion.yaw}
}
