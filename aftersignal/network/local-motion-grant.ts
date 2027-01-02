import {bicycleContains,ridingBicycle} from '../worldgen/bicycle-state.ts'
import {nearRoadHull} from '../worldgen/road-vehicle-state.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
/** Server-only certification of the conservative ordinary walking mode.
 * Grant is sent only to its own opted-in socket, never to the shared frame.
 * No private skill/inventory data is revealed; this is a boolean permission
 * plus the accepted held input and the acknowledged map serial. */
import type {World,Input} from '../sim.ts'
import {sceneOf,onMap,type Scene,type Position} from '../worldgen/scene.ts'
import {around,cells} from '../worldgen/spatial.ts'
import {armPain} from '../survival/model.ts'
import {predictionRadius,type MotionGrant} from './local-prediction.ts'

const geometric=new WeakMap<object,{scene:Scene,x:number,y:number,allowed:boolean}>()
function outdoor(scene:Scene,p:Position){
 const previous=geometric.get(p)
 if(previous&&previous.scene===scene&&previous.x===p.x&&previous.y===p.y)return previous.allowed
 const area=around(p,predictionRadius)
 // Deliberately do not infer indoor stair, door or raised-road transitions.
 // Scene geometry is immutable on server; the short walking grant never
 // approaches any building/door wall, and tile readiness is checked anew.
 const allowed=onMap(scene,p,predictionRadius)&&
  !scene.index.query(area).some(plan=>plan.level===0)&&
  !scene.walls.query(area).some(wall=>wall.level===0)&&
  !scene.roads.query(around(p,8+predictionRadius)).some(road=>road.level||road.link||road.tunnel||road.bridge)
 geometric.set(p,{scene,x:p.x,y:p.y,allowed});return allowed
}
export function localMotionGrant(w:World,id:string,input:Input,ack:number|undefined,graspTargets:Set<string>):MotionGrant|undefined{
 const p=w.players[id],tiles=input.tiles,scene=sceneOf(w)
 if(!p||!w.geo||!scene||!tiles||tiles.warning||!Number.isSafeInteger(ack)||ack!<=0||
  !p.online||p.hp<=1||p.vital.deceased||p.vital.down||p.wake||p.track||(p.level??0)!==0||inAnyVehicle(w,id)||ridingBicycle(w,id)||
  graspTargets.has(id)||p.vital.drag||p.vital.pressure!==undefined||p.vital.syndrome||
  p.job||p.packing||p.vital.job||p.reloading||p.clearJam||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||
  p.push||p.swing||p.aiming||input.run||input.slow||input.quiet||input.resist||p.motion.crouch>.05||
  p.carry.cart||p.bag.power_05||p.bag.auto_01||p.water<=0||p.food<25||p.energy<20||
  !Number.isFinite(p.carry.massG)||!Number.isFinite(p.carry.comfortG)||p.carry.comfortG<=0||p.carry.massG>p.carry.comfortG*.95||
  armPain(p)>=70||p.body.some((z,i)=>z.loss>0||z.pain>=70||i>=6&&z.trauma>=45)||
  !Number.isFinite(input.x)||!Number.isFinite(input.y)||Math.abs(input.x)+Math.abs(input.y)>10000)return
 if(bicycleContains(w,p,predictionRadius)||w.roadVehicles?.some(v=>nearRoadHull(v,p,predictionRadius))||!outdoor(scene,p)||!cells(around(p,predictionRadius)).every(cell=>tiles.ready.has(cell)&&tiles.warm.has(cell)))return
 return {v:1,tick:w.t,ack:ack!,serial:tiles.serial,life:p.vital.life,control:{x:input.x,y:input.y}}
}

