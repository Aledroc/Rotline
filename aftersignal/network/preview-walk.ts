import type {GeoWorld,Scene,Position} from '../worldgen/scene.ts'
import {traversable} from '../worldgen/scene.ts'
import {movementHz,ordinaryWalk,moveInScene} from '../worldgen/locomotion.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
import {lerp} from '../worldgen/shape.ts'
import {predictionRadius,type MotionPoint,type Control} from './local-prediction.ts'

/** One verified fixed walking step, or a fractional display pose between
 * checked endpoints. Does not pass a RegionStream and cannot mutate it. */
export function previewWalk(scene:Scene,w:GeoWorld,base:MotionPoint,from:MotionPoint,control:Control,dt:number):MotionPoint|undefined{
 if(!scene.warm||(from.level??0)!==0||from.track||!Number.isFinite(dt)||dt<0||dt>1000/movementHz)return
 const ready=(q:{x:number,y:number},pad:number)=>distance(base,q)+pad<=predictionRadius&&cells(around(q,pad)).every(cell=>scene.warm!.has(cell))
 const start:Position={x:from.x,y:from.y,level:0},next={...start}
 moveInScene(scene,w,next,control,ordinaryWalk,false,false,undefined,ready,movementHz)
 if((next as Position).track)return
 const q={...lerp(start,next,dt*movementHz/1000),level:0}
 // Refuse the fractional path if the original axis fallback crossed a corner.
 // This is a conservative presentation-only freeze, never an illegal pose.
 if(!ready(q,.41)||!traversable(scene,w,start,q,'walk'))return
 return q
}

