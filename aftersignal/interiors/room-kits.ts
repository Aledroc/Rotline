import {stream} from '../worldgen/spatial.ts'
import {equipment,type FixtureKind,type RoomKind} from './presets.ts'
/** Small authored alternatives, not a per-square-metre copy multiplier.
 * Preserve the essential object first, and distinguish work, storage and rest. */
const kits:Partial<Record<RoomKind,FixtureKind[][]>>={
 living:[['couch','table','chair','board'],['couch','table','chair','radio'],['table','chair','chair','shelf']],
 bedroom:[['cot','nightstand','wardrobe','light'],['cot','nightstand','wardrobe','desk','chair'],['cot','nightstand','locker','light']],
 kitchen:[['table','sink','cold','pantry'],['table','sink','cold','chair'],['table','sink','pantry','cold','basket']],
 bath:[['sink','shower','shelf'],['sink','shower','locker'],['sink','shelf','bench']],
 shower:[['shower','sink','bench'],['shower','bench','locker']],
 stock:[['shelf','basket','log'],['shelf','pallet','notice'],['basket','shelf','shelf']],
 pantry:[['pantry','basket'],['pantry','shelf']],
 tools:[['workbench','parts','locker'],['parts','workbench','basket'],['workbench','maintenance','locker']],
 parts:[['parts','basket','log'],['parts','pallet','locker']],
 office:[['desk','chair','files','board'],['desk','chair','files','radio'],['desk','chair','shelf','map']],
 study:[['desk','chair','shelf'],['desk','chair','files','light']],
 reception:[['till','bench','notice'],['till','chair','chair','log']],
 treatment:[['trolley','couch','medicine','sink'],['trolley','couch','medicine','tray','sink']],
 exam:[['couch','partition','trolley','sink'],['couch','trolley','medicine','sink']],
 changing:[['locker','bench','hooks'],['locker','bench','locker']],
 linen:[['roll','basket','shelf'],['roll','table','basket']],
 break:[['table','chair','cold'],['couch','table','cold']],
 dining:[['table','chair','chair'],['table','bench','chair']],
 utility:[['basket','bench'],['locker','basket','shelf']],
 wash:[['dryer','sink','table','basket'],['dryer','sink','dryer','basket']],
 workshop:[['workbench','fuse','parts','rescue'],['workbench','parts','maintenance','fuse']]
}
export function roomEquipmentV3(id:string,kind:RoomKind,area:number,window:boolean,adjacent:RoomKind[],seed:string){
 const variants=kits[kind]
 if(!variants)return equipment(id,kind,area,window,adjacent,seed)
 const candidates=area<8?variants.filter(v=>v.length<=4):variants
 const choices=candidates.length?candidates:variants
 return choices[Math.floor(stream(seed,'functional-room-v3',id)()*choices.length)].slice()
}

/** Author distinct domestic programs; all include the essential fixture,
 * and no irrelevant appliances are added simply to fill area. A larger
 * room can have a study/chair/reading niche, while a compact one stays usable. */
const domestic:Partial<Record<RoomKind,FixtureKind[][]>>={
 bedroom:[['cot','nightstand','wardrobe','light'],['cot','wardrobe','desk','chair','nightstand'],['cot','nightstand','locker','radio'],['cot','wardrobe','bench','light']],
 kitchen:[['table','sink','cold','pantry'],['table','sink','pantry','basket','chair'],['table','sink','cold','chair','chair'],['table','sink','pantry','cold','shelf']],
 bath:[['sink','shower','shelf'],['sink','shower','locker','roll'],['sink','shower','bench']],
 living:[['couch','table','chair','radio'],['couch','table','chair','chair','shelf'],['couch','table','bench','board'],['couch','table','chair','desk']],
 dining:[['table','chair','chair','shelf'],['table','bench','chair','pantry'],['table','chair','chair','radio']],
 study:[['desk','chair','files','light'],['desk','chair','shelf','radio'],['desk','chair','board','shelf']],
 pantry:[['pantry','basket','shelf'],['pantry','basket','locker']],utility:[['basket','bench','hooks'],['locker','basket','shelf']],wash:[['dryer','sink','table','basket'],['dryer','sink','bench','roll']]
}
export function roomEquipmentV5(id:string,kind:RoomKind,area:number,window:boolean,adjacent:RoomKind[],seed:string){
 const variants=domestic[kind]
 if(!variants)return roomEquipmentV3(id,kind,area,window,adjacent,seed)
 const shortlist=area<9?variants.filter(v=>v.length<=4):variants,choices=shortlist.length?shortlist:variants
 return choices[Math.floor(stream(seed,'functional-room-v5',id,kind)()*choices.length)].slice()
}
