import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import {localVehiclePoint,roadBounds,roadPrototype,roadVehicleLabel,sameDeck,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import type {Position} from '../worldgen/scene.ts'
import {addRoot,touch} from './ledger.ts'
import {setLid} from './climate.ts'
import {emit} from '../sound/events.ts'
import {seedVehicleStore} from '../interiors/supplies.ts'
export const roadCargoKey=(v:RoadVehicle)=>v.id+'/cargo'
/** Exact identity lookup: no suffix/prefix is an authorization. */
export const roadCargoVehicle=(w:World,key:string)=>(w.roadVehicles??[]).find(v=>roadCargoKey(v)===key)
const at=(v:RoadVehicle,x:number,y:number):Position=>({x:v.x+Math.cos(v.yaw)*x-Math.sin(v.yaw)*y,y:v.y+Math.sin(v.yaw)*x+Math.cos(v.yaw)*y,level:v.level??0,track:v.track})
export const roadCargoRear=(v:RoadVehicle)=>at(v,-roadBounds(v).halfLength-.54,0)
/** Real rear contact or the rear section of an actually open bed. The cab,
 * different deck, moving/occupied driver, walls, and seated actors deny access. */
export function roadCargoPoint(w:World,id:string,v:RoadVehicle):Position|undefined{
 const p=w.players[id],{halfLength:L,halfWidth:W}=roadBounds(v),{bedEnd}=roadPrototype(v.kind).cargo
 if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased||inAnyVehicle(w,id)||v.driver||Math.abs(v.speed)>.05||!sameDeck(v,p))return
 const q=localVehiclePoint(v,p);let contact:Position|undefined
 if(q.x<=-L+.10&&q.x>=-L-1.05&&Math.abs(q.y)<=W+.30)contact=at(v,-L-.02,Math.max(-W+.12,Math.min(W-.12,q.y)))
 else if(bedEnd!==undefined&&q.x>=-L+.08&&q.x<=bedEnd&&Math.abs(q.y)>=W*.90&&Math.abs(q.y)<=W+1.05)contact=at(v,q.x,Math.sign(q.y)*(W+.02))
 if(contact&&visible(w,p,contact,false))return contact
}
/** Called only after validated vehicle state on restore, or normal fresh
 * district creation. Older saves receive empty already-rolled storage only;
 * no old bins, inventory, positions, fuel or seats are rewritten. */
export function initializeRoadCargo(w:World,legacy=false){
 const s=w.store!
 for(const v of w.roadVehicles??[]){
  const key=roadCargoKey(v),p=roadPrototype(v.kind),c=p.cargo,old=s.roots[key]
  if(old){
   if(old.kind!=='vehicle'||old.owner||old.where||old.capacityMl!==p.cargoLitres*1000||old.lengthMm!==c.lengthMm||old.maxLoadG!==c.maxLoadG||old.profile!==c.profile||old.tableVersion!==2||!!old.open!==!!v.cargoOpen||old.open&&!old.opened)throw Error('Повреждён грузовой отсек '+key)
   continue
  }
  if(v.cargoOpen)throw Error('Потерян открытый грузовой отсек '+key)
  const b=addRoot(s,key,'vehicle',roadVehicleLabel(v)+' · '+c.label,{capacityMl:p.cargoLitres*1000,lengthMm:c.lengthMm,maxLoadG:c.maxLoadG,searchMs:c.searchMs,opened:false,open:false})
  if(legacy){b.tableVersion=2;b.profile=c.profile;touch(s,b)}
  else seedVehicleStore(w,b,c.profile)
 }
}
export function openRoadCargo(w:World,v:RoadVehicle){
 if(v.cargoOpen)return
 v.cargoOpen=true;v.revision++
 if(roadPrototype(v.kind).cargo.bedEnd===undefined)emit(w,{x:v.x,y:v.y,level:v.level,type:'use',action:'open',t:w.t})
}
export function closeRoadCargo(w:World,v:RoadVehicle){
 const b=w.store?.roots[roadCargoKey(v)]
 if(!b?.open)return
 setLid(w,b,false);delete v.cargoOpen;v.revision++
 if(roadPrototype(v.kind).cargo.bedEnd===undefined)emit(w,{x:v.x,y:v.y,level:v.level,type:'use',action:'close',t:w.t})
}
