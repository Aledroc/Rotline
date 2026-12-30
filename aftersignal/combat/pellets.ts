import type {Point} from '../sim.ts'

/** Independent triangular offsets, bounded by the weapon's base half-angle. */
export function pelletDirections(aim:Point,halfAngleDegrees:number,count:number,random=Math.random):Point[]{
 const length=Math.hypot(aim.x,aim.y)
 if(!length)return []
 const angle=Math.atan2(aim.y,aim.x),limit=halfAngleDegrees*Math.PI/180
 return Array.from({length:count},()=>{
  const a=angle+(random()-random())*limit
  return {x:Math.cos(a),y:Math.sin(a)}
 })
}
