/** Visual-only stacking of the actual streamed, already-verified OSM floor sections.
 * No layout generation, persistence or imported geometry modifications. */
import clip from 'polygon-clipping'
import {byId,type Bounds,type XY} from './worldgen/spatial.ts'
import {surface,type Shape} from './worldgen/shape.ts'
import type {Plan,Scene} from './worldgen/scene.ts'
export const storeyHeight=3.1
export type ExteriorLayer={plan:Plan,base:number,top:number,roofs:readonly Shape[],cutCap?:boolean,screen?:{left:number,right:number,top:number,bottom:number}}
export type ExteriorFamily={id:string,plans:readonly Plan[],frontier:number,minimum:number}
type Cache={families:Map<string,ExteriorFamily>,highest:number,roofs:Map<Plan,readonly Shape[]>}
const cache=new WeakMap<Scene,Cache>()
function structure(scene:Scene){
 let value=cache.get(scene);if(value)return value
 const families=new Map<string,ExteriorFamily>();let highest=0
 for(const [id,plans] of Map.groupBy(scene.map.plans,p=>p.building)){
  plans.sort((a,b)=>a.level-b.level||byId(a,b))
  const frontier=Math.max(...plans.map(p=>p.level)),minimum=plans[0].level
  highest=Math.max(highest,frontier+1);families.set(id,{id,plans,frontier,minimum})
 }
 value={families,highest,roofs:new Map()};cache.set(scene,value);return value
}
function sameShape(a:Shape,b:Shape){return a===b||a.length===b.length&&a.every((ring,i)=>ring.length===b[i].length&&ring.every((v,j)=>v[0]===b[i][j][0]&&v[1]===b[i][j][1]))}
/** Top surface is the exact current footprint minus all next-level sections.
 * Keep courtyards/terraces and never paint an invented roof between floors.
 * Existing polygon-clipping is pinned in the game and reused on visual geometry only. */
export function exposedRoof(plan:Plan,above:readonly Plan[]):readonly Shape[]{
 const covering=above.filter(p=>p.building===plan.building&&p.level===plan.level+1&&p.bounds.left<plan.bounds.right&&p.bounds.right>plan.bounds.left&&p.bounds.bottom<plan.bounds.top&&p.bounds.top>plan.bounds.bottom)
 if(!covering.length)return [plan.shape]
 if(covering.some(p=>sameShape(p.shape,plan.shape)))return []
 return clip.difference(plan.shape,...covering.map(p=>p.shape)).filter(p=>surface(p)>1e-6)
}
export function exteriorHeight(scene:Scene){return structure(scene).highest*storeyHeight}
/** RegionStream already supplies all floors of every requested family, even
 * when a setback doesn't touch the player's current cell. No new stream data. */
export function exteriorFamilies(scene:Scene,area:Bounds):ExteriorFamily[]{
 const c=structure(scene),ids=new Set(scene.index.query(area).map(p=>p.building))
 return [...ids].map(id=>c.families.get(id)!).sort((a,b)=>a.id.localeCompare(b.id))
}
export function exteriorLayer(scene:Scene,family:ExteriorFamily,plan:Plan,level:number):ExteriorLayer{
 const c=structure(scene);let roofs=c.roofs.get(plan)
 if(!roofs){roofs=exposedRoof(plan,family.plans);c.roofs.set(plan,roofs)}
 const base=(plan.level-level)*storeyHeight
 return {plan,base,top:base+storeyHeight,roofs}
}
/** Expand the footprint query toward the projected foreground so a high roof
 * whose ground footprint lies outside a short view is not culled incorrectly.
 * The result still only uses geometry already in the current streamed scene. */
export function stackQuery(area:Bounds,height:number,groundDepthSigns:XY):Bounds{
 const x=height*groundDepthSigns.x,y=height*groundDepthSigns.y
 return {left:area.left+Math.min(0,x),right:area.right+Math.max(0,x),bottom:area.bottom+Math.min(0,y),top:area.top+Math.max(0,y)}
}
