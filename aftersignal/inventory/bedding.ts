import {rescueBedReserved} from '../community/fourth-bed.ts'
import type {World} from '../sim.ts'
import {beginSleep,visible} from '../sim.ts'
import {addRoot,children,line,move,pickupHands,rootOf,touch} from './ledger.ts'
import {refresh,rollDrops} from './actors.ts'
import {freeHands} from '../survival/model.ts'
import {localWalls,planAt,sceneOf,traversable,waterAt} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {distance2} from '../worldgen/shape.ts'
import {tentAt,underTent} from './tent-shape.ts'
import {bedObject,bedPoint,bedSpecs,isBedBase,isBedAccessory,underBed,bedAt,type BedKind,type BedPose,type BedLook} from './bedding-shape.ts'
import type {Root,Thing} from './model.ts'
export const bedFoldMs=2400,bedAddMs=1300,bedDetachMs=900
function look(w:World,b:Root):BedLook|undefined{
 if(b.kind!=='ground'||b.object!==bedObject||b.bedYaw===undefined||!b.where)return
 const list=children(w.store!,b),v=list.find(v=>isBedBase(v.definitionId));if(!v||!isBedBase(v.definitionId))return
 return {kind:v.definitionId,yaw:b.bedYaw,blanket:list.some(v=>v.definitionId==='camp_14'),pillow:list.some(v=>v.definitionId==='home_02')}
}
function occupied(w:World,q:BedPose,except?:string){return Object.entries(w.players).some(([id,p])=>id!==except&&p.online&&underBed(q,p,.07))||w.mobs.some(p=>underBed(q,p,.07))}
function hands(w:World,id:string,v:Thing,count:number){return freeHands(w.players[id])+(rootOf(w.store!,v).kind==='hands'?pickupHands(v):0)>=count}
function placement(w:World,id:string,kind:BedKind){
 const p=w.players[id],scene=sceneOf(w);if(!scene||p.track)return
 const r=bedSpecs[kind],rad=Math.hypot(r.l,r.b),tent=tentAt(w,p),yaw=Math.round(p.motion.yaw/(Math.PI/2))*Math.PI/2
 const point=(x:number,y:number,angle:number):BedPose=>({x:Math.round(x*4)/4,y:Math.round(y*4)/4,level:p.level??0,bedding:{kind,yaw:angle,blanket:false,pillow:false}})
 const options:BedPose[]=[]
 if(tent)options.push({x:tent.x,y:tent.y,level:0,bedding:{kind,yaw:tent.tentYaw,blanket:false,pillow:false}})
 options.push(point(p.x,p.y,yaw))
 for(const d of [.78,1.1,1.32])for(let i=0;i<8;i++){const a=yaw+i*Math.PI/4;options.push(point(p.x+Math.cos(a)*d,p.y+Math.sin(a)*d,yaw))}
 for(const q of options){
  if(distance(p,q)>1.4||!visible(w,p,q,false)||occupied(w,q,id))continue
  const pts=[bedPoint(q,-r.l,-r.b),bedPoint(q,r.l,-r.b),bedPoint(q,r.l,r.b),bedPoint(q,-r.l,r.b)],plan=planAt(scene,q)
  if([q,...pts].some(a=>planAt(scene,a)?.id!==plan?.id||!traversable(scene,w,a,a,'walk')||!plan&&waterAt(scene,a,.15)))continue
  if(pts.some((a,i)=>!traversable(scene,w,a,pts[(i+1)%4],'walk')))continue
  if(localWalls(w,q,rad+.3).some(e=>['door','arch','window','glass'].includes(e.kind)&&distance2(q,e.a,e.b)<(rad+.25)**2))continue
  if(!q.level&&distance(q,w.sites[1])<rad+2.6)continue
  if(w.store!.spots?.some(p=>p.kind==='fire'&&p.until>w.t&&underBed(q,p,.35)))continue
  const conflict=Object.values(w.store!.roots).some(b=>b.kind==='ground'&&b.where&&b.contents.length&&(b.where.level??0)===(q.level??0)&&!b.where.track&&(
   b.tentYaw!==undefined?(distance(b.where,q)<rad+1.3&&!pts.every(p=>underTent({...b.where!,tentYaw:b.tentYaw!},p))):
   b.bedYaw!==undefined?distance(b.where,q)<rad+1.12:underBed(q,b.where,.25)))
  if(!conflict)return q
 }
}
export function deployBed(w:World,id:string,v:Thing){
 const s=w.store!;if(!isBedBase(v.definitionId)||rootOf(s,v).owner!==id||v.bound||v.sealed||v.durability<=0)return 'NO_ACCESS'
 if(!hands(w,id,v,2))return 'NEED_HANDS'
 const q=placement(w,id,v.definitionId);if(!q)return 'Нужен свободный пол или площадка под постель'
 const {bedding,...where}=q,root=addRoot(s,'g/'+(++s.serial).toString(36),'ground','Разложенная постель',{where,object:bedObject})
 const r=move(s,v,root,1,{internal:true});if(r.code){delete s.roots[root.id];return r.code}
 root.bedYaw=bedding.yaw;v.bound='deployed-bed';delete v.active;touch(s,root,v);refresh(w,id);rollDrops(w);return ''
}
function current(w:World,id:string,v:Thing){
 const p=w.players[id],b=rootOf(w.store!,v),l=look(w,b)
 if(!l||!b.where||v.bound!=='deployed-bed'||!visible(w,p,b.where,false)||distance(p,b.where)>1.4)return
 return {b,pose:{...b.where,bedding:l}}
}
export function attachBed(w:World,id:string,v:Thing,base?:Thing){
 const s=w.store!;if(!isBedAccessory(v.definitionId)||rootOf(s,v).owner!==id||v.bound||v.sealed||v.durability<=0||line(s,v).some(x=>'sealed' in x&&x.sealed)||!base||!isBedBase(base.definitionId))return 'NO_ACCESS'
 if(!hands(w,id,v,1))return 'NEED_HANDS'
 const bed=current(w,id,base);if(!bed)return 'Подойдите к разложенной постели'
 if(occupied(w,bed.pose,id)||underBed(bed.pose,w.players[id])&&w.players[id].wake)return 'Сначала освободите постель'
 if(children(s,bed.b).some(x=>x.definitionId===v.definitionId))return 'Такой предмет уже лежит здесь'
 const r=move(s,v,bed.b,1,{internal:true});if(r.code)return r.code
 v.bound='deployed-bed';delete v.active;touch(s,bed.b,v);refresh(w,id);rollDrops(w);return ''
}
export function detachBed(w:World,id:string,v:Thing){
 const s=w.store!,bed=current(w,id,v);if(!bed||!isBedAccessory(v.definitionId))return 'NO_ACCESS'
 if(occupied(w,bed.pose)||!hands(w,id,v,1))return 'Освободите постель и руку'
 const b=addRoot(s,'g/'+(++s.serial).toString(36),'ground','Снятые принадлежности',{where:{...bed.b.where!}})
 const r=move(s,v,b,1,{internal:true});if(r.code){delete s.roots[b.id];return r.code}
 delete v.bound;touch(s,bed.b,v);rollDrops(w);return ''
}
export function foldBed(w:World,id:string,v:Thing){
 const b=current(w,id,v);if(!b||!isBedBase(v.definitionId))return 'NO_ACCESS'
 if(rescueBedReserved(w,b.b.id)||occupied(w,b.pose))return 'Сначала освободите постель · она может быть закреплена за дежурным'
 if(!hands(w,id,v,2))return 'NEED_HANDS'
 delete b.b.bedYaw;delete b.b.object;b.b.label='Сложенная постель'
 const list=children(w.store!,b.b);for(const x of list)delete x.bound;touch(w.store!,b.b,...list);rollDrops(w);return ''
}
export function sleepBed(w:World,id:string,v:Thing){
 const b=current(w,id,v),p=w.players[id]
 if(!b||!isBedBase(v.definitionId)||bedAt(w,p)?.id!==b.b.id||distance(p,b.pose)>.4)return 'Встаньте в центре постели'
 return beginSleep(w,id,false)?'':'Сон недоступен · проверьте осадки, угрозы, раны и припасы'
}
