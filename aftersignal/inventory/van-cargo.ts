import {bicycleCargo,ridingBicycle} from '../worldgen/bicycle-state.ts'
import {bicycleBayApproach} from '../worldgen/bicycle-control.ts'
import {roadGloveVehicle,roadGlovePoint,closeRoadGlove} from './road-lock.ts'
import {roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {roadCargoVehicle,roadCargoPoint,closeRoadCargo} from './road-cargo.ts'
import type {World} from '../sim.ts'
import {vanLocked} from './van-lock.ts'
import {visible} from '../sim.ts'
import {nearVanRear,nearVanGlove} from '../worldgen/van-resources.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {emit} from '../sound/events.ts'
import {setLid} from './climate.ts'

/** Geographic access is reevaluated both at projection and at transaction
 * start/completion. No root contents or revisions are sent beyond reach. */
export function vehicleBayApproach(w:World,id:string,key:string){
 if(key===bicycleCargo)return bicycleBayApproach(w,id)
 if(ridingBicycle(w,id))return false
 const v=roadCargoVehicle(w,key);if(v)return !!roadCargoPoint(w,id,v)
 const glove=roadGloveVehicle(w,key);if(glove)return !!roadGlovePoint(w,id,glove)
 if(key!=='van/trunk'&&key!=='van/glove')return false
 const p=w.players[id],van=w.sites[1]
 if(!p?.online||p.hp<=0||p.vital.down||p.vital.deceased)return false
 if(!w.geo)return Math.hypot(p.x-van.x,p.y-van.y)<=1.4&&visible(w,p,van,false)
 if(inAnyVehicle(w,id))return false
 const reachable=key==='van/trunk'?nearVanRear(w,p):key==='van/glove'?nearVanGlove(w,p):false
 return reachable&&visible(w,p,van,false)
}
export function vehicleBayLocked(w:World,key:string){
 if(key===bicycleCargo)return false
 const v=roadCargoVehicle(w,key);if(v)return !!v.locked&&roadPrototype(v.kind).cargo.bedEnd===undefined
 const glove=roadGloveVehicle(w,key);if(glove)return !!glove.locked
 return vanLocked(w)
}
export function canReachVehicleBay(w:World,id:string,key:string){return !vehicleBayLocked(w,key)&&vehicleBayApproach(w,id,key)}
export function cargoOpenCue(w:World){
 const van=w.sites[1];emit(w,{x:van.x,y:van.y,level:van.level,type:'use',action:'open',t:w.t})
}
export function closeVehicleBay(w:World,key:string){
 const v=roadCargoVehicle(w,key);if(v){closeRoadCargo(w,v);return}
 const glove=roadGloveVehicle(w,key);if(glove){closeRoadGlove(w,glove);return}
 const b=w.store?.roots[key]
 if(!b?.open||!w.geo)return
 setLid(w,b,false)
 if(key==='van/trunk'){
  const van=w.sites[1];emit(w,{x:van.x,y:van.y,level:van.level,type:'use',action:'close',t:w.t})
 }
}
export function closeVehicleCargo(w:World){
 closeVehicleBay(w,'van/trunk');closeVehicleBay(w,'van/glove')
}
