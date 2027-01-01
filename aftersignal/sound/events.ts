import type {World} from '../sim.ts'
import type {Position} from '../worldgen/scene.ts'

export type Cue=Position & {seq:number,t:number,type:string,radius?:number,action?:string,variant?:number,
 emitter?:string,cost?:number,loss?:number,indirect?:boolean}
export function emit(w:World,cue:Omit<Cue,'seq'>){
 const seq=++w.eventSerial
 w.events.push({...cue,seq})
}
export function newCues(initial=0){
 let last=initial
 return (events:Cue[])=>{
  const result=events.filter(e=>e.seq>last)
  for(const e of result)last=Math.max(last,e.seq)
  return result
 }
}
export function stereo(dx:number,dy:number,angle:number){
 const a=angle*Math.PI/2,cs=Math.cos(a),sn=Math.sin(a)
 return ((cs+sn)*dx+(cs-sn)*dy)/(Math.SQRT2*Math.max(1,Math.hypot(dx,dy)))
}
