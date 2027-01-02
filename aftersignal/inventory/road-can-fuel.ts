import type {World} from '../sim.ts'
import type {Thing} from './model.ts'
import {allowsLiquid,definition} from './catalog.ts'
import {drain} from './care.ts'
import {isItem,line,rootOf} from './ledger.ts'
import {awake,freeHands} from '../survival/model.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {ridingBicycle} from '../worldgen/bicycle-state.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {roadBounds,localVehiclePoint,sameDeck,type RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {roadClassPrototype} from '../worldgen/road-prototypes.ts'
import {sceneOf,traversable} from '../worldgen/scene.ts'
import {towFollower,towLeader} from '../worldgen/tow-state.ts'
import {panelHitsHull,roadDoor,roadDoorPanel} from '../worldgen/road-door-geometry.ts'
import {segmentDistance2} from '../worldgen/shape.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {contextId} from '../interiors/context.ts'

/** Existing game-scale 1L manual pour, now explicitly targeted at a real
 * stopped ordinary car. No guessed exact tank/hardware detail: the shared
 * native body side/rear-half is the actual accessible interaction area. */
export const roadCanFuelOption=(v:unknown)=>typeof v==='string'&&v.startsWith('["road-can-fuel"')
export const roadCanFuelToken=(v:RoadVehicle)=>contextId('road-can-fuel',v.id,v.revision)
export const roadCanFuelSupply=(item:Thing)=>!item.ration&&!item.bound&&item.durability>0&&item.fluid?.type==='garage_08'&&item.fluid.ml>0&&definition(item.definitionId).action==='fill'&&allowsLiquid(definition(item.definitionId),'garage_08')
export function roadCanFuelReason(w:World,id:string,v:RoadVehicle){
 const p=w.players[id],scene=sceneOf(w)
 if(!scene||!w.geo||!p?.online||!awake(p)||inAnyVehicle(w,id)||ridingBicycle(w,id)||p.carry.cart||p.vital.drag||p.vital.crateGrip||!w.roadVehicles?.includes(v))return 'Выйдите из транспорта и подойдите к машине'
 if(v.driver||Math.abs(v.speed)>.05||towFollower(w,v.id)||towLeader(w,v.id))return 'Остановите автомобиль, выйдите и отсоедините буксир'
 if(!sameDeck(p,v)||nearRoadVehicle(w,id)!==v)return 'Подойдите к задней боковой стороне автомобиля'
 const b=roadBounds(v),q=localVehiclePoint(v,p),side=Math.sign(q.y),dy=Math.abs(q.y)-b.halfWidth
 if(!side||q.x< -b.halfLength+.22||q.x>-.16||dy<.20||dy>.95)return 'Подойдите к задней боковой стороне автомобиля'
 const c=Math.cos(v.yaw),n=Math.sin(v.yaw),x=q.x,y=side*b.halfWidth,point={x:v.x+x*c-y*n,y:v.y+x*n+y*c,level:v.level,track:v.track}
 if(!traversable(scene,w,p,point,'hand'))return 'Нет доступа к боковой стороне'
 const path={a:p,b:point};if(panelHitsHull(path,w.sites[1],vanPhysics,.035)||w.roadVehicles.some(other=>other!==v&&panelHitsHull(path,other,roadBounds(other),.035)))return 'Нет доступа к боковой стороне'
 for(const body of w.roadVehicles)if(sameDeck(p,body)&&body.openDoors?.some(slot=>{const door=roadDoor(body.kind,slot);if(!door)return true;const leaf=roadDoorPanel(body,door);return segmentDistance2(p,point,leaf.a,leaf.b)<.08**2}))return 'Закройте мешающую боковую дверь'
 const tank=roadClassPrototype(w,v.kind).tank;if(v.fuelMl>=tank)return v.fuelMl>tank?'Бак сверх номинала · сначала расходуйте старый остаток':'Бак заполнен'
 return ''
}
function parse(raw:unknown){
 if(!roadCanFuelOption(raw)||typeof raw!=='string'||raw.length>200)return
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||a.length!==3||a[0]!=='road-can-fuel'||typeof a[1]!=='string'||!Number.isSafeInteger(a[2])||a[2]<0)return;return {id:a[1] as string,revision:a[2] as number}}catch{return}
}
/** Called by the existing timed inventory transaction both before and
 * after work. Exact car revision and actual own accessible container are
 * required; failed/stale or unlike-grade actions never fall back to van. */
export function roadCanFuelCheck(w:World,id:string,can:Thing,raw:unknown){
 const s=w.store,p=w.players[id],ref=parse(raw);if(!s||!p||!ref)return 'NO_ACCESS'
 const v=w.roadVehicles?.find(x=>x.id===ref.id);if(!v||v.revision!==ref.revision)return 'STALE_CONTAINER'
 if(s.items[can.id]!==can||!roadCanFuelSupply(can))return 'NO_ACCESS'
 const root=rootOf(s,can);if(root.owner!==id||root.unavailable||['loaded','installed','overflow'].includes(root.kind))return 'NO_ACCESS'
 if(line(s,can).some(x=>isItem(x)&&x.sealed))return 'SEALED'
 if(!freeHands(p)&&root.kind!=='hands')return 'NEED_HANDS'
 return roadCanFuelReason(w,id,v)
}
export function serviceRoadCanFuel(w:World,id:string,can:Thing,raw:unknown):{code:string,message?:string}{
 const code=roadCanFuelCheck(w,id,can,raw);if(code)return {code}
 const ref=parse(raw)!,v=w.roadVehicles!.find(x=>x.id===ref.id)!,amount=Math.min(can.fluid!.ml,1000,roadClassPrototype(w,v.kind).tank-v.fuelMl)
 if(!amount||!drain(w.store!,can,amount))return {code:'NO_VOLUME'}
 v.fuelMl+=amount;v.revision++ // existing durable inventory mutation/receipt
 return {code:'',message:'Заправлено '+(amount/1000).toLocaleString('ru-RU',{maximumFractionDigits:3})+' л · тот же автомобиль'}
}
