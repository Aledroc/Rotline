import type {GroundItem} from './model.ts'
import type {Position} from '../worldgen/scene.ts'
/** One shared authored footprint for shelter, placement and isometric art.
 * Soft tent is weather cover, never a wall or combat refuge. */
export const tentL=1.04,tentB=.72,tentHeight=1.31
export const campShelter='camp-shelter'
export type TentPose=Position & {tentYaw:number}
export function tentPoint(v:TentPose,x:number,y:number):Position{
 const a=v.tentYaw;return {...v,x:v.x+x*Math.cos(a)-y*Math.sin(a),y:v.y+x*Math.sin(a)+y*Math.cos(a),level:0}
}
export function underTent(v:TentPose,p:Position,pad=0){
 if((p.level??0)!==0||p.track||v.track||v.level)return false
 const dx=p.x-v.x,dy=p.y-v.y,c=Math.cos(v.tentYaw),s=Math.sin(v.tentYaw)
 return Math.abs(dx*c+dy*s)<=tentL+pad&&Math.abs(-dx*s+dy*c)<=tentB+pad
}
const cell=4,key=(x:number,y:number)=>Math.floor(x/cell)+','+Math.floor(y/cell)
const indexCache=new WeakMap<GroundItem[],Map<string,TentPose[]>>()
function index(drops:GroundItem[]){
 let map=indexCache.get(drops);if(map)return map
 map=new Map();indexCache.set(drops,map)
 for(const d of drops){if(d.tentYaw===undefined)continue;const v=d as GroundItem & TentPose
  // For an arbitrary rotation the diagonal encloses the whole soft cover.
  const r=Math.hypot(tentL,tentB)
  for(let x=Math.floor((v.x-r)/cell);x<=Math.floor((v.x+r)/cell);x++)for(let y=Math.floor((v.y-r)/cell);y<=Math.floor((v.y+r)/cell);y++){
   const k=x+','+y,row=map.get(k);if(row)row.push(v);else map.set(k,[v])
  }
 }
 return map
}
export const tentAt=(w:{drops:GroundItem[]},p:Position)=>!p.level&&!p.track?index(w.drops).get(key(p.x,p.y))?.find(v=>underTent(v,p)):undefined
