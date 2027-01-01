import {visible,type World} from '../sim.ts'
import {localWalls,planAt,floorAt,sceneOf,traversable,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {distance2,nearest} from '../worldgen/shape.ts'
import {local,world,inBox} from '../interiors/geometry.ts'
import {addRoot,issue,move,rootOf,touch,line} from './ledger.ts'
import {owned,refresh,rollDrops,wear} from './actors.ts'
import {freeHands} from '../survival/model.ts'
import type {Thing,Root} from './model.ts'

export type StorageKind='crate'|'shelf'|'board'
export type StoragePlacement={kind:StorageKind,where:Position,yaw:number,wall?:string}
export type StorageMount={kind:StorageKind,yaw:number,wall?:string,side?:1|-1}
export const storageRoot='built-storage'
export const mounted=(v:Thing)=>v.storage?.kind==='shelf'&&!!v.storage.wall
export const storageDefinition=(kind:StorageKind)=>kind==='crate'?'home_05':kind==='shelf'?'home_06':'home_11'
const size=(kind:StorageKind)=>kind==='crate'?[.34,.205]:[.49,.16]
function offset(q:Position,yaw:number,x:number,y:number):Position{
 return {...q,x:q.x+Math.cos(yaw)*x-Math.sin(yaw)*y,y:q.y+Math.sin(yaw)*x+Math.cos(yaw)*y}
}
const snap=(n:number)=>Math.round(n*4)/4
function clearOfPortals(w:World,q:Position,r:number){
 return !localWalls(w,q,r+.1).some(e=>['door','arch','window','glass'].includes(e.kind)&&distance2(q,e.a,e.b)<r*r)
}
function sharesSpace(w:World,q:Position,pad:number,ignore?:Thing){
 const s=w.store!,kind=s.roots[ignore?.parent??'']
 return Object.values(s.roots).some(b=>b!==kind&&b.kind==='ground'&&b.where&&(b.where.level??0)===(q.level??0)&&
   !b.where.track&&b.contents.some(id=>!!s.items[id]?.storage)&&distance(q,b.where)<pad)
}
/** Validate once at begin and again immediately before spending. All world
 * positions come from real current geometry; no remote or through-wall use. */
export function validStoragePlacement(w:World,id:string,placement:StoragePlacement,ignore?:Thing){return validStorageAt(w,w.players[id],placement,ignore)}
function validStorageAt(w:World,p:Position,placement:StoragePlacement,ignore?:Thing){
 const scene=sceneOf(w),{where:q,yaw,kind,wall}=placement
 if(!scene||!w.geo||p.track||q.track||!Number.isFinite(yaw)||(p.level??0)!==(q.level??0)||distance(p,q)>1.4||!visible(w,p,q,false)||sharesSpace(w,q,kind==='crate'?.77:1.0,ignore))return false
 const [l,b]=size(kind),points=[offset(q,yaw,l,b),offset(q,yaw,l,-b),offset(q,yaw,-l,b),offset(q,yaw,-l,-b)]
 const plan=planAt(scene,q),floor=floorAt(w,q)
 if(points.some(a=>planAt(scene,a)?.id!==plan?.id))return false
 if(kind==='crate'){
  if(wall||distance(p,q)<.65||!clearOfPortals(w,q,1.0)||!traversable(scene,w,p,q,'walk')||points.some(a=>!traversable(scene,w,a,a,'walk')))return false
  if([...Object.values(w.players).filter(a=>a.online),...w.mobs].some(a=>(a.level??0)===(q.level??0)&&distance(a,q)<.62))return false
 }else{
  if(!wall||!floor||plan?.id!==floor.id)return false
  const e=localWalls(w,p,2.1).find(e=>e.id===wall&&['wall','inside'].includes(e.kind)&&e.owner===floor.id)
  if(!e||distance(e.a,e.b)<1.30)return false
  const at=nearest(q,e),edge=Math.atan2(e.b.y-e.a.y,e.b.x-e.a.x)
  if(Math.abs(Math.sin(yaw-edge))>.01||Math.abs(distance(at,q)-.27)>.015||Math.min(distance(e.a,at),distance(e.b,at))<.57||!clearOfPortals(w,q,.6))return false
  // Solid backing is allowed directly behind the shelf, but the reachable
  // stand and its two ends may not intersect furniture or a passage.
  const d=distance(q,at),stand={...q,x:q.x+(q.x-at.x)/d*.47,y:q.y+(q.y-at.y)/d*.47}
  if(!traversable(scene,w,p,stand,'walk')||[-.45,0,.45].some(x=>{const a=offset(stand,yaw,x,0);return !traversable(scene,w,a,a,'walk')}))return false
  if(floor.fixtures.some(v=>!w.geo?.changes[v.id]?.broken&&points.some(a=>inBox(local(floor.frame,a),v.bounds))))return false
 }
 if(floor?.goals.some(g=>['entry','landing','reserved'].includes(g.type)&&distance(q,world(floor.frame,g.local,floor.level))<(kind==='crate'?.72:.55)))return false
 return true
}
export function findStoragePlacement(w:World,id:string,kind:StorageKind,ignore?:Thing):StoragePlacement|undefined{return findStorageAt(w,w.players[id],kind,ignore)}
export function findBoardPlacementAt(w:World,p:Position){return findStorageAt(w,p,'board')}
function findStorageAt(w:World,p:Position&{motion?:{yaw:number}},kind:StorageKind,ignore?:Thing):StoragePlacement|undefined{
 const scene=sceneOf(w)
 if(!scene||p.track)return
 if(kind==='crate'){
  const yaw=Math.round((p.motion?.yaw??0)/(Math.PI/2))*Math.PI/2
  for(const radius of [.82,1.08,1.32])for(let i=0;i<8;i++){
   const a=yaw+i*Math.PI/4,q={x:snap(p.x+Math.cos(a)*radius),y:snap(p.y+Math.sin(a)*radius),level:p.level??0}
   const row={kind,where:q,yaw}
   if(validStorageAt(w,p,row,ignore))return row
  }
 }else{
  const floor=floorAt(w,p);if(!floor)return
  const walls=localWalls(w,p,1.7).filter(e=>e.owner===floor.id&&['wall','inside'].includes(e.kind)&&distance(e.a,e.b)>=1.3).sort((a,b)=>distance2(p,a.a,a.b)-distance2(p,b.a,b.b))
  for(const e of walls){
   const len=distance(e.a,e.b),axis={x:(e.b.x-e.a.x)/len,y:(e.b.y-e.a.y)/len},at=nearest(p,e)
   const base=Math.max(.6,Math.min(len-.6,Math.round(distance(e.a,at)*4)/4)),yaw=Math.atan2(axis.y,axis.x)
   for(const step of [0,-.25,.25,-.5,.5]){
    const l=base+step;if(l<.6||l>len-.6)continue
    const x=e.a.x+axis.x*l,y=e.a.y+axis.y*l,sign=(p.x-x)*(-axis.y)+(p.y-y)*axis.x>=0?1:-1
    const row={kind,wall:e.id,yaw,where:{x:x-axis.y*.27*sign,y:y+axis.x*.27*sign,level:p.level??0}}
    if(validStorageAt(w,p,row,ignore))return row
   }
  }
 }
}
export const storageReason=(kind:StorageKind)=>kind!=='crate'?'Подойдите к свободному участку глухой стены внутри комнаты':'Нужна свободная площадка рядом, вдали от дверей и лестницы'
function root(w:World,placement:StoragePlacement){
 const s=w.store!;return addRoot(s,'g/'+(++s.serial).toString(36),'ground',placement.kind==='crate'?'Общий ящик · 65 л':'Настенная полка · 40 л / 25 кг',{where:placement.where,object:storageRoot})
}
function mount(w:World,v:Thing,placement:StoragePlacement){
 v.storage={kind:placement.kind,yaw:placement.yaw,...(placement.wall?{wall:placement.wall}:{})}
 if(placement.wall)v.bound='mounted-storage'
 touch(w.store!,v);rollDrops(w)
}
export function buildStorage(w:World,id:string,placement:StoragePlacement){
 const v=issue(w.store!,root(w,placement),storageDefinition(placement.kind),1,w.t);mount(w,v,placement);refresh(w,id);return v
}
function screwdriver(w:World,id:string){const s=w.store!;return owned(s,id,'tools_02').find(v=>v.durability>0&&!line(s,v).some(b=>'sealed' in b&&b.sealed)&&!v.bound)}
export function placeStorage(w:World,id:string,v:Thing){
 const s=w.store!,kind=v.definitionId==='home_06'?'shelf':'crate'
 if(!['home_05','home_06'].includes(v.definitionId)||rootOf(s,v).owner!==id||mounted(v))return 'NO_ACCESS'
 if(kind==='shelf'&&!screwdriver(w,id))return 'Нужна отвёртка в личных вещах'
 if(kind==='shelf'&&v.contents.length)return 'Сначала разгрузите полку'
 const placement=findStoragePlacement(w,id,kind,v);if(!placement)return storageReason(kind)
 const b=root(w,placement),result=move(s,v,b)
 if(result.code){delete s.roots[b.id];return result.code}
 mount(w,v,placement);refresh(w,id);return ''
}
export function removeShelf(w:World,id:string,v:Thing){
 const s=w.store!,p=w.players[id],b=rootOf(s,v),tool=screwdriver(w,id)
 if(!mounted(v)||b.kind!=='ground'||b.object!==storageRoot||!b.where||distance(p,b.where)>1.4||!visible(w,p,b.where,false))return 'NO_ACCESS'
 if(v.contents.length)return 'Сначала разгрузите полку'
 if(!tool||freeHands(p)<2)return 'Нужны свободные руки и отвёртка'
 delete v.storage;delete v.bound;delete b.object;b.label='Снятая полка · на земле';wear(s,tool,1);touch(s,v);rollDrops(w);refresh(w,id);return ''
}
