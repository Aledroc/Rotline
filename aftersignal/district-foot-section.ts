import clip from 'polygon-clipping'
import {edges,intersects,inShape,offset,orientedBox,surface,type Shape} from './worldgen/shape.ts'
import type {XY} from './worldgen/spatial.ts'
import type {Plan} from './worldgen/scene.ts'
import type {ExteriorLayer} from './district-stack.ts'
import {projectionBounds,type GhostReveal} from './district-cut.ts'
// View only. The real isometric camera ray moves h metres along each
// signed ground axis as height increases h; its projected X/Y stay fixed.
// Test the actor silhouette interval against actual polygon rings, holes
// and setbacks, not just three height samples or a screen rectangle.
const edgeCache=new WeakMap<Plan,ReturnType<typeof edges>>()
export function footLayerObstructs(layer:ExteriorLayer,p:XY,signs:XY){
 if(layer.top<=.035||Math.abs(signs.x)!==1||Math.abs(signs.y)!==1)return false
 const lo=Math.max(.035,layer.base-1.9),hi=layer.top,shape=layer.plan.shape,bounds=layer.plan.bounds
 if(hi<=lo)return false
 const side={x:signs.y/Math.SQRT2,y:-signs.x/Math.SQRT2}
 for(const d of [0,-.32,.32]){
  const q=d?offset(p,side,d):p,a=offset(q,signs,lo),b=offset(q,signs,hi)
  if(Math.max(a.x,b.x)<bounds.left||Math.min(a.x,b.x)>bounds.right||Math.max(a.y,b.y)<bounds.bottom||Math.min(a.y,b.y)>bounds.top)continue
  if(inShape(a,shape)||inShape(b,shape))return true
  let outline=edgeCache.get(layer.plan);if(!outline){outline=edges(shape);edgeCache.set(layer.plan,outline)}
  if(outline.some(e=>intersects(a,b,e.a,e.b)))return true
 }
 return false
}
// The only new drawn surface is the real interface of an omitted upper
// storey and the retained one. Existing exposed terraces remain actual
// native roof-material polygons, including all holes. Cache by actual old
// roof-array identity (scene variant-safe), and never mutate a Plan/layer.
const caps=new WeakMap<Plan,WeakMap<readonly Shape[],readonly Shape[]>>()
export function sectionSurface(layer:ExteriorLayer):readonly Shape[]{
 let views=caps.get(layer.plan);if(!views){views=new WeakMap();caps.set(layer.plan,views)}
 const prior=views.get(layer.roofs);if(prior)return prior
 const shape=layer.plan.shape,roofs=layer.roofs
 const result=!roofs.length?[shape]:roofs.length===1&&roofs[0]===shape?[]:clip.difference(shape,...roofs).filter(p=>surface(p)>1e-6)
 views.set(roofs,result);return result
}
export type SectionLayer=ExteriorLayer&{section?:readonly Shape[]}
export type FootSection={layers:readonly SectionLayer[],firstBlocked:number,cutAt:number,local:boolean,omitted:number}
/** Retain the genuine visible lower mass only. If the ground floor itself
 * blocks, retain it too and let a tight actual-foot camera section reveal
 * the observer. No invented floor for a lifted or entirely culled family. */
export function footSection(layers:readonly ExteriorLayer[],p:XY,level:number,signs:XY):FootSection|undefined{
 if(level!==0||!Number.isFinite(p.x)||!Number.isFinite(p.y))return
 const blocked=layers.find(l=>footLayerObstructs(l,p,signs));if(!blocked)return
 const firstBlocked=blocked.plan.level,local=firstBlocked<=level,cutAt=local?level:firstBlocked-1
 const kept=layers.filter(l=>l.plan.level<=cutAt);if(!kept.length)return
 const omitted=layers.length-kept.length
 if(!omitted&&!local)return
 const result=kept.map(l=>{
  if(l.plan.level!==cutAt||!omitted)return l
  // sectionSurface is exactly the union covered by a real next storey;
  // no new rooftop material, detail or geometry enters the imported scene.
  const section=sectionSurface(l);return section.length?{...l,section}:l
 })
 return {layers:result,firstBlocked,cutAt,local,omitted}
}
/** For other objects the cut plane is a solid visual mask, not a physical
 * roof or new traversable floor. Actual roof polygons remain independent
 * complements. The own-foot reveal does not provide x-ray actor/loot access. */
export function sectionOccluder(layer:SectionLayer):ExteriorLayer{
 return layer.section?.length?{...layer,roofs:[...layer.roofs,...layer.section]}:layer
}
export function footReveal(p:XY,project:(x:number,y:number,h?:number)=>number[],k:number):GhostReveal{
 const b=projectionBounds(orientedBox(p,{x:1,y:0},.32,.32),project,1.9),edge=1.1*k
 return {screen:{left:b.left-edge,right:b.right+edge,top:b.top-.25*k,bottom:b.bottom+.25*k},k}
}
