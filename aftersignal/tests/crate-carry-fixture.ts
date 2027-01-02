import assert from 'node:assert/strict'
import {naturalFleet} from './road-density-fixture.ts'
import {spawnHero,clear,visible} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {localWalls,planAt,traversable,type Position} from '../worldgen/scene.ts'
import {roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {roadDoorBlocksMove} from '../worldgen/road-door-geometry.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {buildStorage,validStoragePlacement,type StoragePlacement} from '../inventory/storage.ts'
import {issue,rootOf,mass,verify,capacity} from '../inventory/ledger.ts'
import {rollDrops,refresh,limit} from '../inventory/actors.ts'
import {freeHands} from '../survival/model.ts'
import {distance} from '../worldgen/spatial.ts'
export const directions=[{x:1,y:0,keys:['d','s'],back:['a','w']},{x:-1,y:0,keys:['a','w'],back:['d','s']},{x:0,y:1,keys:['w','d'],back:['s','a']},{x:0,y:-1,keys:['s','a'],back:['w','d']}]
export const at=(p:Position,d:{x:number,y:number},n:number):Position=>({x:p.x+d.x*n,y:p.y+d.y*n,level:0})
/** The normal placed crate constructor and real cargo items, on an actual
 * external passage approaching a real mapped solid wall. Only initial state
 * is isolated; subsequent grip, input, stock and release use actual game. */
export function crateCarryFixture(ids:readonly string[]){
 const {world:w,scene}=naturalFleet();w.mobs=[];delete w.settlement.day;const s=w.store!
 const [a,b,c]=ids,p=w.players[a]=spawnHero(w,'mechanic',0),q=w.players[b]=spawnHero(w,'medic',1)
 readyActor(w,a);readyActor(w,b);assert.equal(freeHands(p),2);assert.equal(freeHands(q),2)
 const solid=w.sites.filter((_,i)=>i!==1).flatMap(site=>localWalls(w,{x:site.x,y:site.y,level:0},24)).filter(e=>e.kind==='wall'&&e.level===0&&distance(e.a,e.b)>3)
 let found:{placement:StoragePlacement,route:typeof directions[number],p:Position,q:Position,wall:string,wallPoint:Position,third:Position}|undefined
 for(const e of solid){if(found)break
  const mx=(e.a.x+e.b.x)/2,my=(e.a.y+e.b.y)/2,L=distance(e.a,e.b),nx=(e.b.y-e.a.y)/L,ny=(e.a.x-e.b.x)/L
  for(const d of directions){if(found)break;if(Math.abs(d.x*nx+d.y*ny)<.92)continue
   const yaw=d.x!==0?Math.PI/2:0,axis={x:Math.cos(yaw),y:Math.sin(yaw)}
   for(const away of [4.8,5.25,5.7]){if(found)break
    const center={x:Math.round((mx-d.x*away)*4)/4,y:Math.round((my-d.y*away)*4)/4,level:0},ends=[at(center,axis,-.67),at(center,axis,.67)],third=at(center,d,-1.10),wallPoint={x:mx,y:my,level:0}
    if(planAt(scene,center)||!ends.every(x=>clear(w,x)&&visible(w,x,center,false))||!clear(w,third)||!visible(w,third,center,false))continue
    const safe=(point:Position,n:number,r:number)=>{const end=at(point,d,n);return traversable(scene,w,point,end,r>.4?'cart':'walk')&&Array.from({length:Math.ceil(n*4)+1},(_,i)=>at(point,d,Math.min(n,i*.25))).every(a=>!planAt(scene,a)&&!nearVanHull(w,a,r)&&!w.roadVehicles!.some(v=>roadHullContains(v,a,r)||roadDoorBlocksMove(v,point,a,r))&&nextSurface(scene,w,point,a)===undefined)}
    if(!safe(center,3.55,.45)||!ends.every(x=>safe(x,3.55,.32))||traversable(scene,w,center,at(center,d,away+.45),'cart'))continue
    Object.assign(p,ends[0]);Object.assign(q,ends[1]);const placement:StoragePlacement={kind:'crate',where:center,yaw}
    if(!validStoragePlacement(w,a,placement))continue
    found={placement,route:d,p:ends[0],q:ends[1],wall:e.id,wallPoint,third}
   }
  }
 }
 assert.ok(found,'actual Vaduz exterior and wall route for physical crate')
 const crate=buildStorage(w,a,found.placement),root=rootOf(s,crate),batteryA=issue(s,crate,'auto_01'),batteryB=issue(s,crate,'auto_01')
 if(c){const third=w.players[c]=spawnHero(w,'mechanic',2);readyActor(w,c);Object.assign(third,found.third)}
 rollDrops(w);refresh(w,a);refresh(w,b);assert.equal(capacity(crate),65000);const grams=mass(s,crate);assert.equal(grams,32200);assert.ok(grams>limit(p)&&p.carry.massG+grams/2<=limit(p)&&q.carry.massG+grams/2<=limit(q));assert.ok(verify(s))
 return {world:w,scene,root,crate,stock:[batteryA.id,batteryB.id],grams,route:found.route,wall:found.wall,wallPoint:found.wallPoint,initial:found.placement.where,initialA:found.p,initialB:found.q}
}
