import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {addRoot,issue,touch} from '../inventory/ledger.ts'
import {roadBounds,roadVehicleLabel,roadRunning,validRoadKind,type RoadVehicle,type RoadVehicleKind} from './road-vehicle-state.ts'
import {roadWheelSize} from './road-prototypes.ts'
import {vanPhysics} from './van-dynamics.ts'
import {fuelLineNoseImpact} from './fuel-line.ts'
import type {Position,Scene} from './scene.ts'
import {emit} from '../sound/events.ts'

export const mufflerDefs=['auto_28','auto_10','auto_29'] as const
export const mufflerDef=(kind:RoadVehicleKind)=>mufflerDefs[['S','M','L'].indexOf(roadWheelSize(kind))]
export const mufflerLabel=(kind:RoadVehicleKind)=>'Глушитель '+roadWheelSize(kind)
export const mufflerKey=(id:string)=>id+'/exhaust-installed'
export type MufflerMounted={part:string,generation:number}
export const motorCueAction='engine-loop'
export const engineHearingBase=18,engineAudioBase=30
/** Nine stable public noise bands; intact >=65 remains exactly the previous
 * engine sound, destroyed reaches the design's x1.8 without per-tick deltas. */
export function exhaustFactor(condition:number){return condition>=65?1:(10+Math.ceil((65-Math.max(0,condition))/65*8))/10}
export const roadExhaustFactor=(w:World,v:RoadVehicle)=>w.store?exhaustFactor(roadMuffler(w.store,v)?.durability??100):v.exhaustNoise??1
export const vanExhaustFactor=(w:World)=>w.store?exhaustFactor(vanMuffler(w.store)?.durability??100):w.vehicleStatus?.exhaustNoise??1
export const roadMuffler=(s:Ledger,v:RoadVehicle):Thing|undefined=>{
 const r=s.roadMufflers?.[v.id],p=r&&s.items[r.part];return p?.definitionId===mufflerDef(v.kind)&&p.parent===mufflerKey(v.id)&&p.count===1?p:undefined
}
export const vanMuffler=(s:Ledger):Thing|undefined=>{
 const p=s.items[s.equipment.auto_10];return p?.definitionId==='auto_10'&&p.parent==='van/installed'&&p.count===1?p:undefined
}
export function validVanMuffler(s:Ledger){
 const n=s.van.exhaustGeneration;if(n===undefined)return !s.equipment.auto_10||!!vanMuffler(s)
 const p=vanMuffler(s);return Number.isSafeInteger(n)&&n>=0&&!!p&&!!s.roots['van/installed']?.contents.includes(p.id)
}
export function validRoadMufflers(s:Ledger){
 const r=s.roadMufflers,roots=Object.values(s.roots).filter(root=>root.id.endsWith('/exhaust-installed'))
 if(r===undefined)return !roots.length
 if(!r||Array.isArray(r)||typeof r!=='object'||Object.keys(r).length!==roots.length)return false
 return roots.every(root=>{
  const id=root.id.slice(0,-'/exhaust-installed'.length),kind=id.split('/')[1],m=r[id]
  if(!validRoadKind(kind)||!new RegExp('^road/'+kind+'/[1-9][0-9]?$').test(id)||root.kind!=='installed'||root.owner||root.where||!m||root.contents.length!==1||root.contents[0]!==m.part||!Number.isSafeInteger(m.generation)||m.generation<0)return false
  const p=s.items[m.part];return p?.definitionId===mufflerDef(kind)&&p.parent===root.id&&p.count===1
 })
}
export function initializeVanMuffler(w:World){
 const s=w.store;if(!w.geo||!s)return
 if(s.van.exhaustGeneration!==undefined){if(!validVanMuffler(s))throw Error('Повреждён глушитель фургона');return}
 const root=s.roots['van/installed'];if(!root)throw Error('Нет узлов фургона')
 const old=vanMuffler(s);if(s.equipment.auto_10&&!old)throw Error('Некорректный прежний глушитель')
 s.equipment.auto_10=(old??root.contents.map(k=>s.items[k]).find(x=>x?.definitionId==='auto_10'&&x.count===1)??issue(s,root,'auto_10')).id;s.van.exhaustGeneration=0
}
export function initializeRoadMufflers(w:World){
 const s=w.store;if(!w.geo||!s)return
 if(!validRoadMufflers(s))throw Error('Повреждены глушители автомобилей')
 const records=s.roadMufflers??={},fleet=w.roadVehicles??[],ids=new Set(fleet.map(v=>v.id))
 if(Object.keys(records).some(id=>!ids.has(id)))throw Error('Глушитель неизвестного автомобиля')
 for(const v of fleet){if(records[v.id]){if(!roadMuffler(s,v))throw Error('Потерян глушитель '+v.id);continue}
  const root=addRoot(s,mufflerKey(v.id),'installed',roadVehicleLabel(v)+' · выхлоп'),p=issue(s,root,mufflerDef(v.kind));records[v.id]={part:p.id,generation:0}}
 if(fleet.length||s.roadMufflers)s.roadMufflers=records
}
function wear(s:Ledger,p:Thing|undefined,speed:number){if(!p||!p.durability)return
 const before=Math.floor(p.durability);p.durability=Math.max(0,p.durability-.003-Math.abs(speed)*.001);if(Math.floor(p.durability)!==before)touch(s,p)}
export const originalRunning=(w:World)=>!!w.driver&&w.fixed&&(w.store?w.store.van.fuel>0&&!w.store.van.heatLocked&&!w.store.van.electricalLocked&&!w.store.van.oilLocked&&!w.store.van.feedLocked:(w.vehicleStatus?.fuelMl??1)>0&&!w.vehicleStatus?.heatLocked&&!w.vehicleStatus?.electricalLocked&&!w.vehicleStatus?.oilLocked&&!w.vehicleStatus?.feedLocked)
export function advanceVanExhaust(w:World){if(w.geo&&w.store&&originalRunning(w))wear(w.store,vanMuffler(w.store),w.sites[1].speed??0)}
export function advanceRoadExhaust(w:World,v:RoadVehicle){if(w.store&&roadRunning(v))wear(w.store,roadMuffler(w.store,v),v.speed)}
/** Real rear hard contact only; the underside exhaust does not receive nose,
 * water, boundary or imaginary damage. Reuse the existing swept nose kernel
 * oriented in reverse. No separate query on free movement. */
export function exhaustRearImpact(scene:Scene,pose:{x:number,y:number,yaw:number,speed:number},b:{halfLength:number,halfWidth:number}){
 return pose.speed<=-3&&fuelLineNoseImpact(scene,{...pose,yaw:pose.yaw+Math.PI,speed:-pose.speed},b)
}
function hit(s:Ledger,p:Thing|undefined,speed:number){if(!p||!p.durability||speed>-3)return
 p.durability=Math.max(0,p.durability-Math.round(Math.abs(speed)*4));touch(s,p)}
export function impactRoadExhaust(w:World,v:RoadVehicle,speed:number,rearSolid:boolean){if(rearSolid&&w.store)hit(w.store,roadMuffler(w.store,v),speed)}
export function impactVanExhaust(w:World,speed:number,rearSolid:boolean){if(rearSolid&&w.geo&&w.store)hit(w.store,vanMuffler(w.store),speed)}
const tail=(p:Position&{yaw?:number},length:number):Position=>({x:p.x-Math.cos(p.yaw??0)*length*.92,y:p.y-Math.sin(p.yaw??0)*length*.92,level:p.level,track:p.track})
/** Fixed stable per-body phase, one actual cue at most per server step.
 * At 12 running bodies this is 3 cues/s average, not 12 events per frame.
 * Engine-off/stalled vehicles issue none. The public audio loop consumes the
 * same sparse state without these internal AI hearing events. */
export function emitRunningVehicleMotor(w:World){
 if(!w.geo||!w.store)return
 const phase=w.t%84;if(phase%6)return
 if(phase===0){
  if(originalRunning(w))emit(w,{...tail(w.sites[1],vanPhysics.halfLength),type:'motor',action:motorCueAction,radius:engineHearingBase*vanExhaustFactor(w),t:w.t})
  return
 }
 const v=w.roadVehicles?.[phase/6-1]
 if(v&&roadRunning(v))emit(w,{...tail(v,roadBounds(v).halfLength),type:'motor',action:motorCueAction,radius:engineHearingBase*roadExhaustFactor(w,v),t:w.t})
}
