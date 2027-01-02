import {wallCutHeight} from './district-cut.ts'
import type {Plan,Piece} from './worldgen/scene.ts'
import type {XY} from './worldgen/spatial.ts'
export const wallEaseMs=150
const full=3.1,low=.43
const zero=Object.freeze([0,0,0,0])
const directions=Array.from({length:4},(_,q)=>Object.freeze(zero.map((_,i)=>Number(i===q))))
export type WallEaseFrame={quarter:number,weights:readonly number[],progress:number,active:boolean}
/** The visual camera has just four discrete directions. Blend their actual
 * front-wall choices, not separate wall fragments. Zero weights mean full
 * exterior (outside a floor). A rapid turn reverses from the last painted
 * weights; no unbounded per-wall map, receipt, geometry or state mutation. */
export function wallCutEase(){
 let seen=false,scope:string|undefined,quarter=0,shown:WallEaseFrame|undefined,from=zero,start=0,running=false
 const settled=(q:number):WallEaseFrame=>({quarter:q,weights:directions[q],progress:1,active:false})
 function frame(next:string|undefined,angle:number,now:number):WallEaseFrame|undefined{
  const q=(Math.trunc(angle)%4+4)%4
  if(!next){seen=true;scope=undefined;shown=undefined;running=false;return}
  if(!seen){seen=true;scope=next;quarter=q;shown=settled(q);return shown}
  if(scope!==next){scope=next;quarter=q;from=zero;start=now;running=true}
  else if(q!==quarter){from=shown?.weights??directions[quarter];quarter=q;start=now;running=true}
  if(!running)return shown??(shown=settled(quarter))
  const progress=Math.max(0,Math.min(1,(now-start)/wallEaseMs))
  if(progress>=1){running=false;return shown=settled(quarter)}
  const ease=progress*progress*(3-2*progress),target=directions[quarter]
  return shown={quarter,weights:from.map((v,i)=>v+(target[i]-v)*ease),progress,active:true}
 }
 return {frame,active:()=>running,reset(){seen=false;scope=undefined;shown=undefined;running=false}}
}
export type WallCutEase=ReturnType<typeof wallCutEase>
/** All fragments of a native exterior supporting line share this plane;
 * at rest return the exact existing target (no floating-point re-render). */
export function easedExteriorHeight(plan:Plan,wall:Piece,p:XY,target:number,frame:WallEaseFrame|undefined,k:number){
 if(!frame?.active||wall.interior)return target
 let weight=0
 for(let q=0;q<4;q++){
  const w=frame.weights[q];if(w<=0)continue
  const a=Math.PI*q/2,c=Math.cos(a),s=Math.sin(a),depth=(v:XY)=>k*((c-s)*v.x-(c+s)*v.y)/2
  if((q===frame.quarter?target:wallCutHeight(plan,wall,p,depth,true))===low)weight+=w
 }
 return weight<=0?full:weight>=1?low:full-(full-low)*weight
}
/** During the only intermediate closed supporting plane, existing pane,
 * latch/mark and door decorations must not protrude above the new height.
 * The true swinging open leaf already clips to its own actual height.
 * Caller restores before top edge/other props; settled old raster untouched. */
export function clipIntermediateWall(c:CanvasRenderingContext2D,a:XY,b:XY,h:number,project:(p:XY,h?:number)=>number[]){
 c.save();c.beginPath();for(const [i,p] of [project(a,0),project(b,0),project(b,h),project(a,h)].entries()){if(i)c.lineTo(p[0],p[1]);else c.moveTo(p[0],p[1])}c.closePath();c.clip()
}
