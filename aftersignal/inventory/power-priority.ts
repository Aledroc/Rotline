import type {World} from '../sim.ts'
import type {Fixture,Interior} from '../interiors/model.ts'
import {floorOf} from '../interiors/layout.ts'
import {palette} from '../interiors/presets.ts'
import {change,floorAt,sceneOf,traversable,type Scene,type Patch} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {level} from '../characters/growth.ts'
import {awake} from '../survival/model.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {ridingBicycle} from '../worldgen/bicycle-state.ts'
import {touch} from './ledger.ts'
import {notify} from './actors.ts'
/** Existing fictional isolated main circuit only. Exact same three draws. */
export const circuitWatts={fridge:48,radio:8,lamps:16} as const
export type PowerLine=keyof typeof circuitWatts
export const priorityLines=['fridge','radio','lamps'] as const
export const priorityLabel:Record<PowerLine,string>={fridge:'Холодильник',radio:'Радио',lamps:'Освещение'}
export const circuitLoad=(w:Pick<World,PowerLine>)=>(w.fridge?circuitWatts.fridge:0)+(w.radio?circuitWatts.radio:0)+(w.lamps?circuitWatts.lamps:0)
const valid=(value:unknown):value is PowerLine=>typeof value==='string'&&Object.hasOwn(circuitWatts,value)
export function powerPriority(w:World){
 const value=w.geo?.changes[w.sites[0].plan??'']?.powerPriority
 return valid(value)?value:undefined
}
export function priorityBinding(w:World,f:Interior,v:Fixture){return !!w.geo&&w.region!=='training'&&f.id===w.sites[0].plan&&v.id===f.id&&v.binding==='main'}
function supply(w:World){const s=w.store,root=s?.roots['home/power'],id=s?.equipment.power_05,part=id&&s?.items[id];return root&&part&&part.definitionId==='power_05'&&part.parent===root.id&&root.contents.includes(part.id)?root:undefined}
function reachable(w:World,id:string,f:Interior,v:Fixture){
 const p=w.players[id],scene=sceneOf(w)
 return !!p?.online&&awake(p)&&!p.track&&!inAnyVehicle(w,id)&&!ridingBicycle(w,id)&&!!scene&&priorityBinding(w,f,v)&&floorAt(w,p)?.id===f.id&&
  distance(p,v.face)<=1.4&&((p.x-v.face.x)*(v.face.x-v.centre.x)+(p.y-v.face.y)*(v.face.y-v.centre.y))>=-.001&&traversable(scene,w,p,v.face,'hand',v.id)
}
export function mayConfigurePriority(w:World,id:string){return w.store?level(w.players[id],'electrical')>=7:w.insights?.electricalPriority===true}
export function priorityReason(w:World){return !w.power||w.store&&!supply(w)?'Подключите реальный резервный блок':undefined}
export function priorityStatus(w:World){
 const chosen=powerPriority(w),off=priorityLines.filter(key=>!w[key]).map(key=>priorityLabel[key]).join(', ')
 return 'Приоритет: '+(chosen?priorityLabel[chosen]:'не задан')+' · нагрузка '+circuitLoad(w)+' Вт · запас '+Math.floor(Math.max(0,w.charge)*.9)+' Вт·ч · отключено: '+(off||'нет')
}
/** Server recomputes own skill+physical reach and actual installed block.
 * Selection is shared only at the existing physical main board. No auto-on. */
export function setPowerPriority(w:World,id:string,subject:string,line:PowerLine|undefined){
 const p=w.players[id],f=p&&floorAt(w,p),v=f?.fixtures.find(x=>x.id===subject),root=supply(w)
 if(!root||!w.power||!p||level(p,'electrical')<7||!f||!v||!reachable(w,id,f,v)||line!==undefined&&!valid(line))return 'Доступ к текущему контуру изменился'
 if(powerPriority(w)!==line){change(w,v.id,{powerPriority:line});touch(w.store!,root)}
 return ''
}
/** Before the old reserve-block debit, only when its existing generator
 * did not supply this tick. Reserve one game hour at the existing .9 usable
 * factor; never enable a device, mint power or rerun a generator. No scans
 * until a real switch transition. Priority OFF / selected consumer OFF -> exact old load. */
export function shedPower(w:World){
 const priority=powerPriority(w)
 if(!priority||!w.power||!w[priority]||w.charge<=0||!supply(w))return
 const available=w.charge*.9;let load=circuitLoad(w)
 if(load<=available+1e-8)return
 const off:PowerLine[]=[]
 for(const line of ['lamps','radio','fridge'] as const){
  if(line===priority||!w[line]||load<=available+1e-8)continue
  w[line]=false;load-=circuitWatts[line];off.push(line)
 }
 if(!off.length)return
 const scene=sceneOf(w),main=w.sites[0].plan!,f=scene&&floorOf(scene,scene.plans.get(main)),node=f?.fixtures.find(v=>v.binding==='main'&&v.id===main)
 // The already existing main controls may have a local lit patch; clear
 // it only for the corresponding actual switched-off line at this site.
 if(f)for(const v of f.fixtures){
  if(w.geo!.changes[v.id]?.lit&&(off.includes('fridge')&&v.kind==='cold'||off.includes('lamps')&&palette[v.kind].action==='power'))change(w,v.id,{lit:false})
 }
 change(w,main,{powerPriority:priority}) // actual shared line transition invalidates an old menu
 touch(w.store!,supply(w)!) // one durable ledger revision at the switch, not every tick
 if(f&&node)for(const id of Object.keys(w.players))if(reachable(w,id,f,node))notify(w,id,'Приоритет: '+priorityLabel[priority]+' · отключены '+off.map(k=>priorityLabel[k]).join(', ')+' · '+load+' Вт',5)
}
/** The optional saved enum can exist only on the real main binding. Old
 * saves with no field stay byte-compatible; no synthetic appliance state. */
export function validatePowerPriority(w:World,scene:Scene,id:string,patch:Patch){
 if(patch.powerPriority===undefined)return
 const f=floorOf(scene,scene.plans.get(id)),v=f?.fixtures.find(x=>x.id===id&&x.binding==='main')
 if(!valid(patch.powerPriority)||!f||!v||!priorityBinding(w,f,v))throw Error('Повреждён приоритет малого контура')
}
