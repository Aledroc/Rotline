import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import {onMap,planAt,sceneOf,traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {contains,distance,grow,touches,type Bounds} from '../worldgen/spatial.ts'
import {edges,inShape,intersects,shapeBounds,xy,lerp,orientedBox,type Shape} from '../worldgen/shape.ts'
import {occupiesRoad} from '../worldgen/roads.ts'
import {roadBounds,roadHullContains} from '../worldgen/road-vehicle-state.ts'
import {roadDoorBlocksMove} from '../worldgen/road-door-geometry.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {crateReserved} from './crate-carry.ts'
import {campAsset,campAssetFits,campCorners,campExits,campExit,campShape,campStatus,campSize,groundLevel,inCamp,isCampCorner,validCampBounds,type CampClaimData,type CampPlan} from './camp-claim-shape.ts'

const overlap=(a:Shape,b:Shape)=>a[0].some(p=>inShape(xy(p),b))||b[0].some(p=>inShape(xy(p),a))||edges(a).some(x=>edges(b).some(y=>intersects(x.a,x.b,y.a,y.b)))
/** Immutable actual geometry, used also for saved claims. Conservative
 * clearance from every covered building/roof, water and real road/foot path.
 * No generated claim polygons are inserted into the scene or collision. */
export function campAreaClear(s:Scene,b:Bounds){
 if(!validCampBounds(b)||s.map.header.terrain==='training')return false
 const pad=grow(b,.35),shape=campShape(pad)
 if(campCorners(pad).some(v=>!contains(s.map.header.bounds,v,.32)))return false
 if(s.index.some(pad,v=>v.level>=0&&overlap(shape,v.shape))||s.water.some(pad,v=>overlap(shape,v.shape)))return false
 if(s.roads.some(pad,v=>!v.tunnel&&(v.vehicle||v.foot)&&occupiesRoad(shape,v,.05)))return false
 // Actual campaign/system spawn and immutable landing/access positions.
 const reserved=grow(b,2.2)
 if(s.map.spawn.some(v=>inCamp(reserved,v))||s.map.places.some(v=>[v,v.door,v.outside].some(q=>q&&inCamp(reserved,q))))return false
 if(s.fuel.some(reserved,v=>inCamp(reserved,v)))return false
 return true
}
function pairBounds(a:NonNullable<ReturnType<typeof campAsset>>,b:NonNullable<ReturnType<typeof campAsset>>){
 const x=shapeBounds(a.shape),y=shapeBounds(b.shape)
 return grow({left:Math.min(x.left,y.left),right:Math.max(x.right,y.right),bottom:Math.min(x.bottom,y.bottom),top:Math.max(x.top,y.top)},.65)
}
function existing(w:World,c:CampClaimData){
 return Object.values(w.store!.baseClaims??{}).some(v=>v.camp&&(v.camp.tent===c.tent||v.camp.crate===c.crate||touches(v.camp.bounds,c.bounds,.25)))
}
const closeReach=(w:World,a:Position,b:Position)=>distance(a,b)<=1.4&&visible(w,a,b,false)
const openWalk=(w:World,s:Scene,a:Position,b:Position)=>onMap(s,a,.32)&&onMap(s,b,.32)&&!planAt(s,a)&&!planAt(s,b)&&traversable(s,w,a,b,'walk')
function exitOpen(w:World,s:Scene,c:CampClaimData){
 const e=campExit(c)
 return !!e&&openWalk(w,s,e.inside,e.outside)&&[0,.25,.5,.75,1].every(t=>{
  const q={...lerp(e.inside,e.outside,t),level:0};return !nearVanHull(w,q,.32)&&!(w.roadVehicles??[]).some(v=>roadHullContains(v,q,.32)||roadDoorBlocksMove(v,e.inside,e.outside,.32))
 })
}
function eligiblePair(w:World,id:string,t:NonNullable<ReturnType<typeof campAsset>>,c:NonNullable<ReturnType<typeof campAsset>>){
 const actor=w.players[id],s=sceneOf(w)!
 return distance(actor,t.q)<=4&&distance(actor,c.q)<=4&&distance(t.q,c.q)<=3&&visible(w,actor,t.q,false)&&visible(w,actor,c.q,false)&&!crateReserved(w,c.r.id)&&!overlap(t.shape,c.shape)&&!planAt(s,t.q)&&!planAt(s,c.q)
}
function siteOpen(w:World,s:Scene,c:CampClaimData){
 const b=grow(c.bounds,.25),shape=campShape(b),hull=(v:Position&{yaw?:number},l:number,k:number)=>groundLevel(v)&&overlap(shape,orientedBox(v,{x:Math.cos(v.yaw??0),y:Math.sin(v.yaw??0)},l,k))
 const van=w.sites[1];if(hull(van,vanPhysics.halfLength,vanPhysics.halfWidth)||(w.roadVehicles??[]).some(v=>{const d=roadBounds(v);return hull(v,d.halfLength,d.halfWidth)}))return false
 return campAreaClear(s,c.bounds)&&!existing(w,c)&&campCorners(c.bounds).every(p=>openWalk(w,s,p,p))&&exitOpen(w,s,c)
}
export function prepareCamp(w:World,id:string):{code:string,plan?:CampPlan}{
 const s=sceneOf(w),a=w.players[id],store=w.store!
 if(!s||!w.geo||!groundLevel(a)||planAt(s,a)||s.map.header.terrain==='training')return {code:'Нужна настоящая открытая площадка'}
 // One explicit operation, bounded nearby candidates (stable ID tie).
 const local=w.drops.filter(d=>groundLevel(d)&&distance(d,a)<=4),nearest=(kind:'tent'|'crate')=>local.flatMap(d=>{
  if(kind==='tent'?d.tentYaw===undefined:d.storage?.kind!=='crate')return []
  const v=store.roots[d.id]?.contents[0],asset=v&&campAsset(store,v,kind)
  return asset?[asset]:[]
 }).sort((x,y)=>distance(x.q,a)-distance(y.q,a)||x.v.id.localeCompare(y.v.id)).slice(0,4)
 const tents=nearest('tent'),crates=nearest('crate')
 if(!tents.length||!crates.length)return {code:'Рядом нужны развёрнутая палатка и поставленный ящик 65 л'}
 let overlapClaim=false,nearCorner=false
 for(const t of tents)for(const c of crates){
  if(!eligiblePair(w,id,t,c))continue
  const bounds=pairBounds(t,c),anchor=campCorners(bounds).sort((p,q)=>distance(a,p)-distance(a,q)).find(p=>closeReach(w,a,p))
  if(!anchor)continue
  nearCorner=true
  if(!campAreaClear(s,bounds))continue
  for(const e of campExits(bounds).sort((p,q)=>distance(anchor,p.inside)-distance(anchor,q.inside))){
   const camp={bounds,tent:t.v.id,crate:c.v.id,exit:e.outside}
   if(existing(w,camp)){overlapClaim=true;continue}
   if(!siteOpen(w,s,camp)||!openWalk(w,s,a,anchor))continue
   return {code:'',plan:{camp,anchor,tentRoot:t.r.id,crateRoot:c.r.id,tentPose:t.pose,cratePose:c.pose}}
  }
 }
 return {code:overlapClaim?'Участок или его вещи уже относятся к постоянному убежищу':nearCorner?'Нужна свободная площадка и проход вдали от стен, воды, дорог и общих мест':'Подойдите к углу площадки рядом с палаткой и ящиком'}
}
/** Same real physical identities, unchanged placement, fresh actual geometry
 * and authority at completion. Never silently substitute a different pair. */
export function validCampPlan(w:World,id:string,p:CampPlan){
 const s=sceneOf(w),a=w.players[id],store=w.store!
 if(!s||!groundLevel(a)||planAt(s,a)||!isCampCorner(p.camp.bounds,p.anchor)||!closeReach(w,a,p.anchor))return false
 const t=campAsset(store,p.camp.tent,'tent'),c=campAsset(store,p.camp.crate,'crate')
 return !!t&&!!c&&t.r.id===p.tentRoot&&c.r.id===p.crateRoot&&t.pose===p.tentPose&&c.pose===p.cratePose&&
  JSON.stringify(pairBounds(t,c))===JSON.stringify(p.camp.bounds)&&eligiblePair(w,id,t,c)&&siteOpen(w,s,p.camp)&&openWalk(w,s,a,p.anchor)&&campAssetFits(p.camp.bounds,t)&&campAssetFits(p.camp.bounds,c)
}
export function campReport(w:World,c:CampClaimData){
 const s=sceneOf(w),status=campStatus(w.store!,c),exit=!!s&&exitOpen(w,s,c)
 return {text:'Палатка '+(status.tent?'развёрнута':'отсутствует')+' · ящик 65 л '+(status.crate?'на месте':'отсутствует')+' · проход '+(exit?'свободен':'недоступен')+' · участок '+campSize(c.bounds).toFixed(1)+' м²',ready:status.tent&&status.crate&&exit}
}
export function validSavedCamp(s:Scene,c:CampClaimData){
 const e=campExit(c)
 return !!e&&campAreaClear(s,c.bounds)&&contains(s.map.header.bounds,e.outside,.32)&&!planAt(s,e.outside)
}
