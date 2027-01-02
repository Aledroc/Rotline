import type {World} from '../sim.ts'
import {beginSleep,visible} from '../sim.ts'
import {addRoot,move,rootOf,touch} from './ledger.ts'
import {refresh,rollDrops} from './actors.ts'
import {freeHands} from '../survival/model.ts'
import {localWalls,planAt,sceneOf,traversable,waterAt} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {distance2} from '../worldgen/shape.ts'
import {campShelter,tentAt,tentL,tentB,tentPoint,underTent,type TentPose} from './tent-shape.ts'
import type {Thing} from './model.ts'
export const tentDeployMs=4200,tentFoldMs=2800
const radius=Math.hypot(tentL,tentB)
function allowed(w:World,id:string,q:TentPose){
 const p=w.players[id],s=sceneOf(w);if(!s||p.level||p.track||distance(p,q)>1.4||!visible(w,p,q,false))return false
 const samples=[q,...[-tentL,0,tentL].flatMap(x=>[-tentB,0,tentB].map(y=>tentPoint(q,x,y)))]
 if(samples.some(a=>planAt(s,a)||waterAt(s,a,.23)||!traversable(s,w,a,a,'walk')))return false
 // Check entire edge segments in addition to the sampled interior.
 const pts=[tentPoint(q,-tentL,-tentB),tentPoint(q,tentL,-tentB),tentPoint(q,tentL,tentB),tentPoint(q,-tentL,tentB)]
 if(pts.some((a,n)=>!traversable(s,w,a,pts[(n+1)%4],'walk')))return false
 if(localWalls(w,q,radius+.4).some(e=>distance2(q,e.a,e.b)<(radius+.25)**2))return false
 if(Object.values(w.players).some(a=>a.online&&underTent(q,a,.13))||w.mobs.some(a=>underTent(q,a,.13)))return false
 if(w.store!.spots?.some(a=>a.kind==='fire'&&a.until>w.t&&underTent(q,a,.5)))return false
 if(Object.values(w.store!.roots).some(b=>b.kind==='ground'&&b.where&&b.contents.length&&(b.where.level??0)===0&&!b.where.track&&
   (b.tentYaw!==undefined?distance(q,b.where)<2*radius+.12:underTent(q,b.where,.35))))return false
 // Do not occupy the existing van hull / door clearances. This conservative
 // metrical exclusion is only placement validation, not collision physics.
 if(distance(q,w.sites[1])<radius+2.64)return false
 return true
}
export function tentPlacement(w:World,id:string){
 const p=w.players[id];if(!p||p.level||p.track)return
 for(const r of [1.15,1.32])for(let i=0;i<8;i++){
  const a=p.motion.yaw+i*Math.PI/4,q={x:Math.round((p.x+Math.cos(a)*r)*4)/4,y:Math.round((p.y+Math.sin(a)*r)*4)/4,level:0,tentYaw:Math.round((a+Math.PI/2)/(Math.PI/2))*Math.PI/2}
  if(allowed(w,id,q))return q
 }
}
export function deployTent(w:World,id:string,v:Thing){
 const s=w.store!,p=w.players[id],origin=rootOf(s,v)
 if(v.definitionId!=='camp_01'||v.durability<=0||v.bound||v.sealed||v.count!==1||origin.owner!==id)return 'NO_ACCESS'
 if(freeHands(p)+(origin.kind==='hands'?1:0)<2)return 'NEED_HANDS'
 const q=tentPlacement(w,id);if(!q)return 'Нужна свободная площадка снаружи, вдали от стен, воды и фургона'
 const {tentYaw,...where}=q,b=addRoot(s,'g/'+(++s.serial).toString(36),'ground','Развёрнутая палатка',{where,object:campShelter})
 const result=move(s,v,b);if(result.code){delete s.roots[b.id];return result.code}
 b.tentYaw=tentYaw;v.bound='deployed-tent';delete v.active;touch(s,b,v);refresh(w,id);rollDrops(w);return ''
}
function deployed(w:World,id:string,v:Thing){
 const p=w.players[id],b=rootOf(w.store!,v)
 if(v.definitionId!=='camp_01'||b.kind!=='ground'||b.object!==campShelter||b.tentYaw===undefined||!b.where||b.contents.length!==1||v.bound!=='deployed-tent'||p.track||distance(p,b.where)>1.4||!visible(w,p,b.where,false))return
 return {b,pose:{...b.where,tentYaw:b.tentYaw}}
}
export function foldTent(w:World,id:string,v:Thing){
 const tent=deployed(w,id,v);if(!tent)return 'NO_ACCESS'
 if(freeHands(w.players[id])<2)return 'NEED_HANDS'
 const {b,pose}=tent
 if(Object.values(w.players).some(p=>p.online&&underTent(pose,p,.05))||w.mobs.some(p=>underTent(pose,p,.05)))return 'Сначала освободите палатку'
 delete b.tentYaw;delete b.object;delete v.bound;b.label='Сложенная палатка';touch(w.store!,b,v);rollDrops(w);return ''
}
export function sleepTent(w:World,id:string,v:Thing){
 const tent=deployed(w,id,v),p=w.players[id]
 if(!tent||!underTent(tent.pose,p)||!tentAt(w,p))return 'Войдите под тент'
 return beginSleep(w,id,false)?'':'Сон недоступен · проверьте угрозы, раны и припасы'
}
