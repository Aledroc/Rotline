import type {World} from '../sim.ts'
import type {Ledger,Thing} from '../inventory/model.ts'
import {issue,touch} from '../inventory/ledger.ts'
import {airSlots,airDef,airDeficit,lowAirflow,type AirSlot} from './engine-air-spec.ts'
export function vanAirPart(s:Ledger,slot:AirSlot):Thing|undefined{
 const p=s.items[s.equipment[airDef[slot]]];return p?.definitionId===airDef[slot]&&p.parent==='van/installed'&&p.count===1?p:undefined
}
export function validVanAir(s:Ledger){
 const g=s.van.airGeneration;if(g===undefined)return true
 return Number.isSafeInteger(g)&&g>=0&&airSlots.every(slot=>{const p=vanAirPart(s,slot);return !!p&&s.roots['van/installed']?.contents.includes(p.id)})
}
export function initializeVanAir(w:World){
 const s=w.store;if(!s||!w.geo)return
 const root=s.roots['van/installed'];if(!root)throw Error('Нет установленных деталей фургона')
 if(s.van.airGeneration!==undefined){if(!validVanAir(s))throw Error('Потеряны вентилятор / фильтр фургона');return}
 for(const slot of airSlots){const def=airDef[slot],old=vanAirPart(s,slot);if(s.equipment[def]&&!old)throw Error('Некорректный прежний узел '+def);if(!old)s.equipment[def]=(root.contents.map(k=>s.items[k]).find(x=>x?.definitionId===def&&x.count===1)??issue(s,root,def)).id}
 s.van.airGeneration=0
}
export function vanIntakeDeficit(w:World){return w.geo&&w.store?airDeficit(vanAirPart(w.store,'airFilter')?.durability??100):0}
export function wearFan(s:Ledger,fan:Thing|undefined,speed:number,temp:number){if(!fan?.durability)return;const before=Math.floor(fan.durability);fan.durability=Math.max(0,fan.durability-.001-.002*lowAirflow(speed)-(temp>=100?.02:0));if(Math.floor(fan.durability)!==before)touch(s,fan)}
export function wearIntake(s:Ledger,filter:Thing|undefined,speed:number){if(!filter?.durability)return;const before=Math.floor(filter.durability);filter.durability=Math.max(0,filter.durability-.001-Math.abs(speed)*.0006);if(Math.floor(filter.durability)!==before)touch(s,filter)}
