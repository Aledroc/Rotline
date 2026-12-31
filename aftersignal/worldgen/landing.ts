import {roleName} from './roles.ts'
import {planAt,traversable,type Overview,type Plan,type Position,type Scene} from './scene.ts'
import {distance} from './spatial.ts'
import {inShape} from './shape.ts'
export type LandingTarget={id:string,index:number,label:string,near:{x:number,y:number},levels:number,levelSource:'tag'|'height'|'default'|'mixed'|'snapshot'|'model'}
export type LandingPreview=Overview & {landings:LandingTarget[]}
const staticWorld={sites:[]}
/** A house marker is only an invitation to use its real authored approach.
 * The current world still validates enemy presence, occupancy and collision. */
export function landingAnchor(scene:Scene,planId:string):Position|undefined{
 if(typeof planId!=='string'||!planId||planId.length>512)return
 const p=scene.plans.get(planId)
 if(!p||p.level!==0||!p.usable||!p.entry||!p.access||!p.approach||p.kind==='abandoned')return
 const q={...p.approach,level:0}
 if(planAt(scene,q)||!traversable(scene,staticWorld,q,q,'walk')||!traversable(scene,staticWorld,q,{...p.access,level:0},'unlocked'))return
 return q
}
const title=(p:Plan)=>roleName(p.uses[0]?.kind??p.kind)
const cache=new WeakMap<Scene,LandingPreview>()
export function landingPreview(scene:Scene):LandingPreview{
 const saved=cache.get(scene);if(saved)return saved
 // overview.footprints is generated in this exact ground-plan order.
 const landings:LandingTarget[]=[]
 const groups=Map.groupBy(scene.map.plans,p=>p.building)
 const levelInfo=new Map<string,Pick<LandingTarget,'levels'|'levelSource'>>()
 function info(p:Plan):Pick<LandingTarget,'levels'|'levelSource'>{
  const cached=levelInfo.get(p.building);if(cached)return cached
  const rows=(groups.get(p.building)??[p]).filter(v=>v.level>=0)
  const levels=new Set(rows.map(v=>v.level)).size
  const sources=new Set(rows.map(v=>v.floorSource??(scene.map.header.kind==='osm'?'snapshot':'model')))
  const result:Pick<LandingTarget,'levels'|'levelSource'>={levels,levelSource:sources.size===1?[...sources][0]:'mixed'}
  levelInfo.set(p.building,result);return result
 }
 let index=0
 for(const p of scene.map.plans){
  if(p.level!==0)continue
  const q=landingAnchor(scene,p.id)
  if(q)landings.push({id:p.id,index,label:title(p),near:{x:q.x,y:q.y},...info(p)})
  index++
 }
 const result={...scene.map.overview,landings};cache.set(scene,result);return result
}
export function chooseLanding(preview:LandingPreview,point:{x:number,y:number}){
 const exact=preview.landings.find(v=>inShape(point,preview.footprints[v.index]))
 if(exact)return exact
 // A visible approach marker, not a guessed nearby unrelated building.
 return preview.landings.filter(v=>distance(point,v.near)<=1.8).sort((a,b)=>distance(point,a.near)-distance(point,b.near)||a.id.localeCompare(b.id))[0]
}
export const landingKey=(region:string)=>'rotline:landing:'+region
export function readLanding(storage:Pick<Storage,'getItem'>,region:string):{id:string,label:string}|undefined{
 try{const v=JSON.parse(storage.getItem(landingKey(region))??'null');if(typeof v?.id==='string'&&v.id.length<=512&&typeof v.label==='string')return {id:v.id,label:v.label.slice(0,80)}}catch{}
}
