import {validForageRows} from './forage-state.ts'
import {validMarketHolds} from './market-hold-state.ts'
import {validBodyMud} from '../worldgen/vehicle-mud.ts'
import {solarObject,solarPowerRoot,solarPowerPrefix,solarCapacityWh,validSolarMount} from './solar-panel-state.ts'
import {filterCapacityMl,validFilterResource} from './water-filter-state.ts'
import {validBaseClaims,baseBoardRoot} from './base-claim-state.ts'
import {cargoUsableVolume,validCargoBlock,legacyCargoEnvelope,mappedPickupCargo} from './cargo-volume.ts'
import {validTowLedger} from '../worldgen/tow-state.ts'
import {validSpareCondition} from '../worldgen/wheel-hardware-state.ts'
import {validRoadHardware,validVanHardware} from '../worldgen/wheel-hardware.ts'
import {validTyrePressure} from '../worldgen/tyre-pressure-state.ts'
import {validRoadShocks,validVanShocks} from '../worldgen/vehicle-suspension.ts'
import {validRoadMufflers,validVanMuffler} from '../worldgen/vehicle-exhaust.ts'
import {validFuelLine} from '../worldgen/fuel-line.ts'
import {validVanAir} from '../worldgen/engine-air.ts'
import {validVanFeed} from '../worldgen/engine-feed.ts'
import {validVanHeadlights} from '../worldgen/van-headlights.ts'
import {validRoadHeadlights} from '../worldgen/road-headlights.ts'
import {validRoadRearGlass} from '../worldgen/road-rear-glass.ts'
import {validRoadFrontGlass} from '../worldgen/road-front-glass.ts'
import {validRoadLocks} from './road-lock.ts'
import {validRoadWindows} from '../worldgen/road-windows.ts'
import {validRoadOil} from '../worldgen/road-oil.ts'
import {validRoadCooling} from '../worldgen/road-cooling.ts'
import {validRoadBrakes} from '../worldgen/road-brakes.ts'
import {validRoadWheels} from '../worldgen/road-wheels.ts'
import {validVanHood} from './van-hood.ts'
import {validRoadElectrical} from '../worldgen/road-electrical.ts'
import {validVanLock} from './van-lock.ts'
import {validVanWindows} from '../worldgen/van-windows.ts'
import {validFrontBody} from '../worldgen/van-body.ts'
import {validBrakeState} from '../worldgen/van-brakes.ts'
import {validOilState} from '../worldgen/van-oil.ts'
import {validInstalledWheels} from '../worldgen/van-wheels.ts'
import {isBedBase,isBedAccessory} from './bedding-shape.ts'
import {allowsLiquid,balanceVersion,catalog,definition,fuelTypes,liquidMass,type Definition} from './catalog.ts'
import {validPreserved} from './preservation.ts'
import {magazineSpec} from './magazine-spec.ts'
import type {Ledger,Root,RootKind,Bin,Thing,Fluid} from './model.ts'

export const gramLimit=1_000_000_000
export function ledger(seed:string):Ledger{
 return {version:balanceVersion,serial:0,rev:0,seed,roots:{},items:{},searched:{},receipts:{},equipment:{},history:{},
  van:{tyre:'M',fuel:6000,diesel:0,oil:3000,coolant:4200,service:0,tow:false},
  base:{comfort:0,heat:0,wire:0,defence:0,crops:0,tended:0,water:0,log:[]}}
}
export const isItem=(v:Bin):v is Thing=>'definitionId' in v
export const item=(s:Ledger,id:string)=>Object.hasOwn(s.items,id)?s.items[id]:undefined
export const bin=(s:Ledger,id:string):Root|Thing|undefined=>item(s,id)??(Object.hasOwn(s.roots,id)?s.roots[id]:undefined)
export const children=(s:Ledger,b:Bin)=>b.contents.map(id=>s.items[id])
export function addRoot(s:Ledger,id:string,kind:RootKind,label:string,parameters:Partial<Root>={}){
 if(!id||id in s.roots||id in s.items)throw Error('Повтор ёмкости '+id)
 const root:Root={capacityMl:gramLimit,lengthMm:5000,maxLoadG:gramLimit,...parameters,id,kind,label,rev:0,contents:[]}
 s.roots[id]=root
 return root
}
/** A line includes the queried bin and ends at its one world or character root. */
export function line(s:Ledger,b:Root|Thing){
 const result=[b]
 while(isItem(b)){
  const parent=bin(s,b.parent)
  if(!parent||result.includes(parent))throw Error('Цикл или пропущен родитель '+b.id)
  b=parent;result.push(b)
 }
 return result
}
export const rootOf=(s:Ledger,b:Root|Thing)=>line(s,b).at(-1) as Root
export function inside(s:Ledger,b:Bin):Thing[]{
 return children(s,b).flatMap(v=>[v,...inside(s,v)])
}
/** Device charge is derived from mounted cells. Pulling one cuts the circuit. */
export function syncCells(s:Ledger,v:Thing){
 const d=definition(v.definitionId)
 if(!d.accepts?.some(id=>id.startsWith('power_')))return
 const required=d.detail?.batterySlots??1,cells=children(s,v)
 v.charge=cells.length===required?Math.min(...cells.map(c=>c.charge)):0
 if(!v.charge&&v.active)v.active=false
}
/** One revision per changed slot and per ancestor, including common ones. */
export function touch(s:Ledger,...bins:(Root|Thing)[]){
 const changed=new Set(bins.flatMap(b=>line(s,b)))
 for(const b of changed){
  if(isItem(b))syncCells(s,b)
  else if(b.legacyCargo&&!legacyCargoStillNeeded(s,b))delete b.legacyCargo
  b.rev++
 }
 s.rev++
}
export function fluid(type:string,ml:number,quality=100,tempC=20):Fluid{
 return {type,ml,quality,tempC,warm:0}
}
function defaults(s:Ledger,d:string,parent:string,count:number,t:number):Thing{
 const def=definition(d),id='i'+(++s.serial).toString(36)
 if(item(s,id)||!Number.isSafeInteger(count)||count<=0||count>def.stack||fuelTypes.includes(d))throw Error('Некорректная стопка '+d)
 return {id,definitionId:d,parent,slot:id,count,durability:100,dirt:0,wet:0,tempC:20,warm:0,born:t,aged:t,charge:def.charge,
  contents:[],rev:0,...(d==='camp_08'?{filterMl:filterCapacityMl}:{}),...(def.waterMl?{fluid:fluid(d,def.waterMl)}:{})}
}
const slot=(v:Thing,dest:Root|Thing)=>!isItem(dest)&&dest.kind==='body'?definition(v.definitionId).slot:v.id
/** Low-level constructor for trusted sources. Deposits from play always pass through move(). */
export function issue(s:Ledger,parent:Root|Thing,definitionId:string,count=1,t=0){
 const v=defaults(s,definitionId,parent.id,count,t)
 v.slot=slot(v,parent)
 s.items[v.id]=v
 parent.contents.push(v.id);touch(s,parent)
 return v
}
export function consume(s:Ledger,v:Thing,n=1){
 if(v.contents.length||v.magRounds||!Number.isSafeInteger(n)||n<1||n>v.count||item(s,v.id)!==v)return false
 const p=bin(s,v.parent)!
 v.count-=n
 if(!v.count){
  p.contents.splice(p.contents.indexOf(v.id),1)
  delete s.items[v.id];touch(s,p)
 }else touch(s,v)
 return true
}
/** The existing wettable tags and exact rounded water-mass rule.
 * Reuse them for exposed pickup cargo and its derived retained load. */
export const wettableCargo=(v:Thing,d:Definition=definition(v.definitionId))=>['wear','wash','guard','carry'].includes(d.tag)
const wetMassG=(v:Thing,d:Definition=definition(v.definitionId))=>wettableCargo(v,d)?Math.round(d.massG*v.wet*.003):0
export function mass(s:Ledger,b:Root|Thing):number{
 let total=0
 if(isItem(b)){
  const d=definition(b.definitionId)
  total=(d.massG-d.waterMl)*b.count+(b.rainFrame?3500:0)
  if(b.magRounds)total+=definition(magazineSpec(b.definitionId)!.round).massG*b.magRounds
  if(b.fluid)total+=liquidMass(b.fluid.type,b.fluid.ml)
  if(b.ration)total+=175*b.ration
  total+=wetMassG(b,d)
 }
 for(const v of children(s,b))total+=mass(s,v)
 return total
}
export function volume(s:Ledger,v:Thing):number{
 const d=definition(v.definitionId)
 const folded=d.tag==='carry'&&![6,12].includes(d.number)||d.id==='wash_09'||d.id==='utility_10'
 return d.volumeMl*v.count+(folded?used(s,v):0)
}
export const used=(s:Ledger,b:Bin):number=>children(s,b).reduce((a,v)=>a+volume(s,v),0)
export const capacity=(b:Root|Thing)=>isItem(b)?definition(b.definitionId).capacityMl:b.capacityMl
export const pickupHands=(v:Thing)=>definition(v.definitionId).hands
export function limits(s:Ledger,b:Root|Thing){
 const d=isItem(b)?definition(b.definitionId):undefined
 const all=children(s,b),cap=capacity(b)
 if(used(s,b)>cap)return 'NO_VOLUME'
 if(all.some(v=>definition(v.definitionId).lengthMm>(isItem(b)?d!.insideLength:b.lengthMm)))return 'TOO_LONG'
 if(isItem(b)){
  if(d?.accepts&&all.some(v=>!d.accepts!.includes(v.definitionId)))return 'INCOMPATIBLE'
  if(d?.accepts&&d.id!=='clinic_05'&&all.length>(d.detail?.batterySlots??1))return 'NO_SLOT'
  if(d?.id==='ammo_12'&&all.some(v=>definition(v.definitionId).tag!=='ammo'))return 'INCOMPATIBLE'
  if(d?.id==='carry_08'&&all.some(v=>!['ranged_01','ranged_02'].includes(v.definitionId)))return 'INCOMPATIBLE'
  if(d?.id==='carry_12'&&mass(s,b)-d.massG>d.detail!.maxLoadG!)return 'TOO_HEAVY'
  if(d?.id==='home_06'&&b.storage?.wall&&mass(s,b)-d.massG>25000)return 'TOO_HEAVY'
 }else{
  if(mass(s,b)>b.maxLoadG)return 'TOO_HEAVY'
  if(b.kind==='hands'&&all.reduce((a,v)=>a+pickupHands(v),0)>2)return 'NEED_HANDS'
  if(b.kind==='sling'&&(all.length>1||all.some(v=>!['ranged','melee'].includes(definition(v.definitionId).tag))))return 'INCOMPATIBLE'
  if(b.kind==='body'){
   const slots=new Set(all.map(v=>definition(v.definitionId).slot))
   if(slots.size!==all.length||slots.has('')||slots.has('grip'))return 'NO_SLOT'
  }
 }
 return ''
}
/** Existing goods can passively gain the existing rounded wet mass in a
 * real mapped open pickup bed. No new allowance is stored: only the water
 * mass of exposed DIRECT items may explain excess over the lawful dry
 * envelope. Nested/protected wet mass still counts normally. New deposits
 * continue to call strict limits(), not this retained-goods check. */
function retainedCargoLimits(s:Ledger,root:Root){
 const old=root.legacyCargo&&legacyCargoEnvelope(root),envelope=old?{...root,...old}:root
 const code=limits(s,envelope)
 if(code!=='TOO_HEAVY'||s.vehicleClassVersion!==1||!mappedPickupCargo(root))return code
 const water=children(s,root).reduce((n,v)=>n+(v.sealed?0:wetMassG(v)),0)
 return water?limits(s,{...envelope,maxLoadG:envelope.maxLoadG+water}):code
}
/** A former dry-envelope marker never survives simply because the now
 * lawful existing cargo absorbed water. Clear once the new dry envelope
 * alone accounts for its contents; never re-create it through weather. */
export const legacyCargoStillNeeded=(s:Ledger,root:Root)=>!!retainedCargoLimits(s,{...root,legacyCargo:undefined})
export function personalRoots(s:Ledger,owner:string){
 return Object.values(s.roots).filter(r=>r.owner===owner)
}
export function load(s:Ledger,owner:string){
 return personalRoots(s,owner).reduce((kg,r)=>kg+children(s,r)
  .reduce((n,v)=>n+(r.kind==='body'&&v.definitionId==='carry_12'?0:mass(s,v)),0),0)
}
function height(s:Ledger,v:Thing):number{
 return definition(v.definitionId).capacityMl?1+Math.max(0,...children(s,v).map(x=>height(s,x))):0
}
export type Attempt={code:string,id?:string}
export type Allowance={limit?:number,preview?:boolean,internal?:boolean}
export function move(s:Ledger,v:Thing,dest:Root|Thing,count=v.count,options:Allowance={}):Attempt{
 const src=bin(s,v.parent)
 if(!src||bin(s,dest.id)!==dest||item(s,v.id)!==v||!src.contents.includes(v.id))return {code:'NOT_FOUND'}
 if(!Number.isSafeInteger(count)||count<=0||count>v.count||src===dest&&count===v.count)return {code:'BAD_COUNT'}
 if(!options.internal&&(!isItem(src)&&(src.solar||src.id.startsWith(solarPowerPrefix))||!isItem(dest)&&(dest.solar||dest.id.startsWith(solarPowerPrefix))))return {code:'RESERVED'}
 if(v.storage?.wall||!isItem(src)&&(src.object===baseBoardRoot||src.tentYaw!==undefined||src.bedYaw!==undefined&&!(options.internal&&isBedAccessory(v.definitionId)&&!isItem(dest)&&dest.kind==='ground'&&!dest.object)))return {code:'RESERVED'} // unmount empty shelf before transport
 if(!isItem(dest)&&dest.bedYaw!==undefined&&!(options.internal&&isBedAccessory(v.definitionId)))return {code:'NO_SLOT'}
 if(!isItem(dest)&&['built-storage','rain-collector','camp-shelter',baseBoardRoot].includes(dest.object??'')&&dest.contents.length)return {code:'NO_SLOT'}
 const chain=line(s,dest)
 if(chain.includes(v))return {code:'CYCLE'}
 if(chain.length-1+height(s,v)>2)return {code:'TOO_DEEP'}
 if(!options.internal){
  if([...chain,...line(s,src)].some(b=>isItem(b)&&b.sealed))return {code:'SEALED'}
  if(isItem(dest)&&!capacity(dest))return {code:'INCOMPATIBLE'}
 }
 const end=chain.at(-1) as Root
 const left=!end.owner&&!!rootOf(s,src).owner
 const before=end.owner?load(s,end.owner):0
 // A deformed actual cargo root remains valid up to its original physical
 // capacity, but a new deposit may not increase an over-usable load.
 const cargoBefore=end.cargoBlocked?used(s,end):0
 const partial=count!==v.count,index=src.contents.indexOf(v.id),oldSlot=v.slot
 const changed=partial?{...v,id:'i'+(++s.serial).toString(36),contents:[],rev:0,count}:v
 if(partial){s.items[changed.id]=changed;v.count-=count}
 else src.contents.splice(index,1)
 dest.contents.push(changed.id);changed.parent=dest.id;changed.slot=slot(changed,dest)
 const roots=end.owner?personalRoots(s,end.owner):[]
 const occupied=roots.some(r=>r.kind==='body'&&children(s,r).some(x=>x.definitionId==='carry_12'))&&
  roots.some(r=>r.kind==='hands'&&children(s,r).reduce((a,v)=>a+pickupHands(v),0)>1)
 const error=chain.map(b=>limits(s,b)).find(Boolean)||(end.cargoBlocked&&used(s,end)>Math.max(cargoBefore,cargoUsableVolume(end))?'CARGO_BLOCKED':'')||(occupied?'NEED_HANDS':'')
 const after=end.owner?load(s,end.owner):0
 const code=error||(after>before&&after>(options.limit??gramLimit)?'OVERLOAD':'')
 if(code||options.preview){
  dest.contents.pop()
  if(partial){v.count+=count;delete s.items[changed.id];s.serial--}
  else {src.contents.splice(index,0,v.id);v.parent=src.id;v.slot=oldSlot}
  return {code}
 }
 if(left)changed.leftByGroup=true
 // Picking up the only rain vessel stops collection and removes the role
 // from its old floor position. Preview/failed moves never reach this point.
 if(!isItem(src)&&src.rain&&!src.contents.length){delete src.rain;delete src.object;src.label='На земле'}
 touch(s,src,changed,v)
 return {code:'',id:changed.id}
}
export const stackFields=['definitionId','durability','dirt','wet','tempC','warm','charge','keyOwner','filterMl','sealed','bound','active','cooked','meal','preserved','ration','prepared','jammed','needsCycle','magRounds'] as const
export function compatible(a:Thing,b:Thing){
 return a!==b&&!a.fluid&&!b.fluid&&!a.contents.length&&!b.contents.length&&
  (a.maxDurability??100)===(b.maxDurability??100)&&!!a.severeRepair===!!b.severeRepair&&stackFields.every(k=>a[k]===b[k])&&
  (!definition(a.definitionId).life||a.born===b.born&&a.aged===b.aged)
}
export function combine(s:Ledger,a:Thing,b:Thing){
 if(a.parent!==b.parent||!compatible(a,b)||a.count+b.count>definition(a.definitionId).stack)return 'INCOMPATIBLE'
 if(item(s,a.id)!==a||item(s,b.id)!==b)return 'NOT_FOUND'
 const p=bin(s,a.parent)!
 if(isItem(p)&&p.sealed)return 'SEALED'
 if(a.leftByGroup)b.leftByGroup=true
 b.count+=a.count
 p.contents.splice(p.contents.indexOf(a.id),1);delete s.items[a.id]
 touch(s,b)
 return ''
}
export function pour(s:Ledger,a:Thing,b:Thing,ml:number,limit=gramLimit){
 if(!a.fluid||a===b||!Number.isSafeInteger(ml)||ml<=0||ml>a.fluid.ml)return 'BAD_COUNT'
 if(item(s,a.id)!==a||item(s,b.id)!==b)return 'NOT_FOUND'
 const f=a.fluid,g=b.fluid,d=definition(b.definitionId)
 if(rootOf(s,b).rain&&f.type!=='drink_01')return 'INCOMPATIBLE'
 if(b.ration||!allowsLiquid(d,f.type)||g&&g.type!==f.type)return 'INCOMPATIBLE'
 const next=ml+(g?.ml??0)
 if(next>d.liquidMl)return 'NO_VOLUME'
 const paths=[...line(s,a),...line(s,b)]
 if(paths.some(v=>isItem(v)&&v.sealed))return 'SEALED'
 const sourceRoot=rootOf(s,a),targetRoot=rootOf(s,b),owner=targetRoot.owner,prior=owner?load(s,owner):0
 const average=(k:'quality'|'tempC'|'warm')=>(f[k]*ml+(g?.[k]??0)*(g?.ml??0))/next
 b.fluid={type:f.type,ml:next,quality:average('quality'),tempC:average('tempC'),warm:Math.max(f.warm,g?.warm??0)}
 if(f.ml===ml)delete a.fluid
 else a.fluid={...f,ml:f.ml-ml}
 const error=paths.map(x=>x===sourceRoot&&sourceRoot!==targetRoot?retainedCargoLimits(s,sourceRoot):limits(s,x)).find(Boolean)||(owner&&load(s,owner)>Math.max(limit,prior)?'OVERLOAD':'')
 if(error){
  a.fluid=f
  if(g)b.fluid=g
  else delete b.fluid
  return error
 }
 touch(s,a,b)
 return ''
}

/** Reject a damaged graph before any recursion, including disconnected cycles. */
export function verify(s:Ledger,legacySedans?:ReadonlySet<string>){
 const valid=(n:number)=>Number.isFinite(n)&&n>=0
 const integer=(n:number)=>valid(n)&&Number.isSafeInteger(n)
 if(!s.seed||s.version!==balanceVersion||!integer(s.rev)||!integer(s.serial)||s.vehicleClassVersion!==undefined&&s.vehicleClassVersion!==1)throw Error('Несовместимый склад')
 const seen=new Set<string>()
 const walk=(b:Root|Thing,id:string,depth:number)=>{
  if(!b||b.id!==id||seen.has(id)||!integer(b.rev)||!Array.isArray(b.contents))throw Error('Дубль или пропуск '+id)
  seen.add(id)
  if(isItem(b)){
   if(!/^i[0-9a-z]+$/.test(id)||parseInt(id.slice(1),36)>s.serial||!catalog.has(b.definitionId))throw Error('Определение '+id)
   const d=definition(b.definitionId)
   if(!integer(b.count)||b.count<1||b.count>d.stack||fuelTypes.includes(d.id)||!Number.isFinite(b.tempC)||
    !valid(b.charge)||!valid(b.warm)||!integer(b.born)||!integer(b.aged)||b.aged<b.born||
    ![b.durability,b.dirt,b.wet].every(n=>valid(n)&&n<=100))throw Error('Состояние '+id)
   if(b.bound==='deployed-solar'&&!rootOf(s,b).solar||b.bound==='solar-reserve'&&!rootOf(s,b).id.startsWith(solarPowerPrefix))throw Error('Солнечная деталь без установки '+id)
   if(b.storage!==undefined){
    const m=b.storage,r=rootOf(s,b)
    if(!Number.isFinite(m.yaw)||!(m.kind==='crate'&&d.id==='home_05'&&!m.wall||m.kind==='shelf'&&d.id==='home_06'&&typeof m.wall==='string'&&m.wall&&r.kind==='ground'&&r.object==='built-storage'&&b.bound==='mounted-storage'||m.kind==='board'&&d.id==='home_11'&&typeof m.wall==='string'&&m.wall&&(m.side===1||m.side===-1)&&r.kind==='ground'&&r.object===baseBoardRoot&&b.bound==='mounted-base-board'))throw Error('Размещение мебели '+id)
   }
   if(b.preserved!==undefined&&!validPreserved(b))throw Error('Сушёная порция '+id)
   if(b.meal!==undefined&&(b.meal!=='stew'||b.definitionId!=='fresh_01'||b.cooked!==true))throw Error('Приготовленная порция '+id)
   if(b.ration!==undefined&&(d.id!=='kitchen_12'||b.ration!==1&&b.ration!==2||b.fluid||b.count!==1))throw Error('Походный набор '+id)
   if(!validTyrePressure(b)||!validSpareCondition(b))throw Error('Состояние давления шины / диска запаски '+id)
   if(b.maxDurability!==undefined&&(!integer(b.maxDurability)||b.maxDurability<5||b.maxDurability>100||b.durability>b.maxDurability))throw Error('Предел прочности '+id)
   if(b.severeRepair!==undefined&&typeof b.severeRepair!=='boolean')throw Error('Ремонт предмета '+id)
   if(b.jammed!==undefined&&(typeof b.jammed!=='boolean'||d.tag!=='ranged'||d.number>8))throw Error('Задержка оружия '+id)
   if(!validFilterResource(b))throw Error('Ресурс картриджа фильтра некорректен '+b.id)
   if(b.rainFrame&&(d.id!=='camp_15'||!valid(b.rainFrame.dirt)||b.rainFrame.dirt>100||!integer(b.rainFrame.overflowMl)||b.rainFrame.overflowMl>1e9))throw Error('Каркас дождесборника '+id)
   if(b.needsCycle!==undefined&&(typeof b.needsCycle!=='boolean'||!['ranged_04','ranged_06'].includes(d.id)))throw Error('Затвор оружия '+id)
   if(b.magRounds!==undefined&&(!integer(b.magRounds)||!magazineSpec(d.id)||b.magRounds>magazineSpec(d.id).capacity||b.count!==1))throw Error('Патроны в магазине '+id)
   if(d.capacityMl&&depth>2||!d.capacityMl&&b.contents.length)throw Error('Вложение '+id)
   const f=b.fluid
   if(f&&(!catalog.has(f.type)||!allowsLiquid(d,f.type)||!integer(f.ml)||!f.ml||f.ml>d.liquidMl||
    !Number.isFinite(f.tempC)||!valid(f.warm)||!valid(f.quality)||f.quality>100))throw Error('Жидкость '+id)
  }else{
   if(![b.capacityMl,b.lengthMm,b.maxLoadG].every(integer))throw Error('Ёмкость '+id)
   if(!validCargoBlock(b)||b.legacyCargo!==undefined&&(b.legacyCargo!==true||s.vehicleClassVersion!==1||!legacyCargoEnvelope(b)))throw Error('Повреждён грузовой отсек '+id)
   if(b.bedYaw!==undefined){const rows=children(s,b);if(!Number.isFinite(b.bedYaw)||b.kind!=='ground'||b.object!=='portable-bed'||!b.where||b.where.track||!rows[0]||!isBedBase(rows[0].definitionId)||rows.length>3||rows.some((v,i)=>!v||v.bound!=='deployed-bed'||i>0&&!isBedAccessory(v.definitionId))||new Set(rows.map(v=>v.definitionId)).size!==rows.length)throw Error('Разложенная постель '+id)}
   if(b.tentYaw!==undefined){const v=s.items[b.contents[0]];if(!Number.isFinite(b.tentYaw)||b.kind!=='ground'||b.object!=='camp-shelter'||!b.where||b.where.level||b.where.track||b.contents.length!==1||v?.definitionId!=='camp_01'||v?.bound!=='deployed-tent')throw Error('Развёрнутая палатка '+id)}
   if(b.solar){const r=b.solar,v=s.items[b.contents[0]];if(b.kind!=='ground'||b.object!==solarObject||!b.where||b.where.level||b.where.track||b.contents.length!==1||v?.definitionId!=='power_16'||v.bound!=='deployed-solar'||!validSolarMount(r))throw Error('Солнечный модуль '+id)}
   if(b.id.startsWith(solarPowerPrefix)){const panel=s.roots[b.object??''],v=s.items[b.contents[0]];if(!panel?.solar||b.id!==solarPowerRoot(panel.id)||b.kind!=='installed'||b.owner||!b.where||!panel.where||b.where.x!==panel.where.x||b.where.y!==panel.where.y||b.where.level!==panel.where.level||b.contents.length!==1||v?.definitionId!=='power_05'||v.bound!=='solar-reserve'||v.active||v.charge>solarCapacityWh||s.equipment.power_05===v.id)throw Error('Солнечный накопитель '+id)}
   if(b.rain){const r=b.rain,v=s.items[b.contents[0]],large=r.yaw!==undefined;if(b.kind!=='ground'||b.object!=='rain-collector'||!b.where||b.contents.length!==1||!integer(r.sampled)||!integer(r.published)||r.published>r.sampled||!valid(r.pending)||r.pending>(large?1e9:10000)||!(large?v?.definitionId==='camp_15'&&!!v.rainFrame&&Number.isFinite(r.yaw)&&valid(r.depth??0)&&(r.depth??0)<=1e6&&!b.where.level&&!b.where.track:v?.definitionId==='camp_07'&&r.depth===undefined))throw Error('Дождесборник '+id)}
  }
  for(const key of b.contents){
   const v=item(s,key)
   if(!v||v.parent!==id||v.slot!==slot(v,b))throw Error('Связь '+key)
   walk(v,key,depth+1)
  }
  const problem=limits(s,b)
  if(problem&&(isItem(b)||retainedCargoLimits(s,b)))throw Error('Нарушена вместимость '+id+' · '+problem)
 }
 for(const [id,b] of Object.entries(s.roots))walk(b,id,0)
 if(seen.size!==Object.keys(s.items).length+Object.keys(s.roots).length)throw Error('Предмет без владельца')
 if(!validForageRows(s.forage))throw Error('Повреждено восстановление природного участка')
 if(!validMarketHolds(s))throw Error('Повреждена бронь лота каравана')
 if(!validBaseClaims(s))throw Error('Повреждены доски убежища')
 if(!validVanHardware(s)||!validRoadHardware(s))throw Error('Некорректные ступицы и диски')
 if(!validTowLedger(s))throw Error('Повреждена буксирная связка')
 if(!validInstalledWheels(s))throw Error('Некорректные установленные колёса')
 if(!validOilState(s))throw Error('Некорректное состояние двигателя')
 if(!validBrakeState(s))throw Error('Некорректное состояние тормозов')
 if(!validFuelLine(s.van.fuelLine))throw Error('Некорректная топливная линия фургона')
 if(!validFrontBody(s))throw Error('Некорректное состояние кузова')
 if(!validBodyMud(s.van.bodyMud))throw Error('Некорректная грязь кузова фургона')
 if(!validVanLock(s))throw Error('Некорректное состояние замка фургона')
 if(!validVanHood(s))throw Error('Некорректное состояние капота фургона')
 if(!validRoadFrontGlass(s))throw Error('Некорректные лобовые стёкла дорожных машин')
 if(!validRoadRearGlass(s))throw Error('Некорректные задние стёкла дорожных машин')
 if(!validVanAir(s))throw Error('Некорректные вентилятор / фильтр фургона')
 if(!validVanFeed(s))throw Error('Некорректные узлы подачи фургона')
 if(!validVanShocks(s)||!validRoadShocks(s))throw Error('Некорректная подвеска')
 if(!validVanMuffler(s)||!validRoadMufflers(s))throw Error('Некорректный глушитель')
 if(!validVanHeadlights(s))throw Error('Некорректные фары фургона')
 if(!validRoadHeadlights(s))throw Error('Некорректные фары дорожных машин')
 if(!validRoadLocks(s))throw Error('Некорректные ключи / бардачки дорожных машин')
 if(!validRoadElectrical(s))throw Error('Некорректные пусковые узлы автомобилей')
 if(!validRoadWheels(s))throw Error('Некорректные установленные шины дорожных машин')
 if(!validRoadBrakes(s))throw Error('Некорректные тормоза дорожных машин')
 if(!validRoadCooling(s))throw Error('Некорректное охлаждение дорожных машин')
 if(!validRoadOil(s))throw Error('Некорректная смазка дорожных машин')
 if(!validRoadWindows(s,legacySedans))throw Error('Некорректные пассажирские стёкла дорожных машин')
 if(!validVanWindows(s))throw Error('Некорректное состояние стёкол')
 for(const [id,mount] of Object.entries(s.refrigerators??{})){
  const root=mount&&s.roots[mount.root],block=root&&s.items[root.contents[0]]
  if(!root||root.id!=='cold-power/'+id||root.kind!=='installed'||root.object!==id||root.owner||
    !root.where||root.contents.length!==1||block?.definitionId!=='power_05'||block.parent!==root.id||
    s.equipment.power_05===block.id||!integer(mount.at))throw Error('Питание холодильника '+id)
 }
 return true
}
