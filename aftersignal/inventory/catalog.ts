import balance from './balance.json' with {type:'json'}
import data from '../data.json' with {type:'json'}
import {validate} from './schema.ts'
import {meleeSpecs} from '../combat/melee-spec.ts'

export const balanceVersion=balance.version
export const tickHour=3000
export const bagCapacity=[16000,36000,2000,24000,8000,32000,1200,1150,11500,27000,9000,90000]
const bagLength=[500,825,245,600,400,560,185,260,480,640,420,2100]
const bagSlot=['back','back','waist','side','side','grip','pouch','holster','side','grip','side','trailer']
const garment=['shirt','shirt','mid','mid','mid','coat','coat','coat','coat','coat','pants','pants','pants','base','socks','neck']
const guard=['head','head','eyes','eyes','face','knees','arms','gloves','gloves','feet','feet','feet','vest','vest']
const slots:Record<string,string>={clinic_08:'face',clinic_09:'gloves',clinic_10:'coat',clinic_11:'side'}
const liquidCapacity:Record<string,number>={
 kitchen_01:3200,kitchen_03:300,kitchen_04:850,kitchen_06:620,kitchen_11:1800,kitchen_12:720,
 garage_07:10000,camp_06:1000,camp_07:10000,camp_15:80000,farm_04:8000,home_10:1200
}
const capacity:Record<string,number>={
 power_13:10,power_14:5,power_12:19,signal_02:20,signal_06:225,utility_02:19,
 clinic_05:6000,clinic_11:2400,wash_09:16000,pocket_05:80,pocket_12:190,
 ammo_12:1850,utility_10:3200,home_05:65000,home_06:40000
}
const bottle=[500,1500,330,500,500,1000,1000,500,500,250,500,320]
export const fuelTypes=['garage_08','garage_09','garage_10','garage_11']
export const waterTypes=['drink_01','drink_02','drink_11']
const perishable:Record<string,number>={
 fresh_09:72,fresh_10:72,fresh_11:120,fresh_12:18,fresh_13:12,fresh_14:48,fresh_15:36,fresh_16:24,
 drink_06:24,drink_07:36,drink_12:24,clinic_12:6
}
const detailed=new Map(data.items.map(d=>[d.id,d]))
const n=(id:string)=>Number(id.slice(-2))
export type Definition={
 id:string,name:string,tag:string,number:number,massG:number,volumeMl:number,lengthMm:number,
 action:string,value:number,slot:string,capacityMl:number,insideLength:number,liquidMl:number,
 waterMl:number,stack:number,food:number,hands:1|2,life:number,damage:number,armor:number,charge:number,
 accepts?:string[],durationMs:number,detail?:typeof data.items[number]
}
export const groups=new Map(data.catalogGroups.map(g=>[g.tag,g]))
function resolve(d:typeof data.catalog[number]):Definition{
 const {id,tag}=d,i=n(id)-1
 const detail=detailed.get(id)
 const [massG,volumeMl,lengthMm,action,value]=(balance[tag as keyof typeof balance] as (number|string)[][])[i] as [number,number,number,string,number]
 const caps=tag==='carry'?bagCapacity[i]:capacity[id]??0
 const slot=tag==='carry'?bagSlot[i]:tag==='wear'?garment[i]:tag==='guard'?guard[i]:slots[id]??''
 const lightStack=['snack','fresh','cans','pantry'].includes(tag)||tag==='med'&&!detail?.charges||tag==='build'&&i>=5||
  tag==='salvage'||tag==='farm'&&i>=5&&i!==12||tag==='ammo'&&i<7||['wash_08','pocket_06'].includes(id)
 const waterMl=tag==='drink'?bottle[i]:0
 const charge=detail?.charges??detail?.chargePct??detail?.wattHours??(tag==='power'&&i<4||id==='clinic_06'?100:0)
 const hands=massG>=7000||lengthMm>900||tag==='ranged'&&i>=2?2:1
 return {...d,number:i+1,massG,volumeMl,lengthMm,action,value,slot,capacityMl:caps,
  insideLength:tag==='carry'?bagLength[i]:caps?Math.max(150,lengthMm-20):0,liquidMl:waterMl||liquidCapacity[id]||0,
  waterMl,stack:lightStack?(tag==='ammo'?250:tag==='build'||tag==='salvage'?100:20):1,
  food:detail?.food??(tag==='fresh'?12:tag==='cans'?24:16),
  hands,life:perishable[id]??(tag==='fresh'?96:0),damage:detail?.damage??(tag==='melee'?meleeSpecs[i].damage:0),
  armor:detail?.armor??(tag==='guard'?[.4,.46,.12,.17,.1,.22,.21,.23,.12,.25,.16,.08,.54,.04][i]:tag==='wear'?.06:0),
  accepts:detail?.accepts??({power_12:['power_03'],power_14:['power_02'],signal_06:['power_04'],utility_02:['power_03']} as Record<string,string[]>)[id],charge,durationMs:detail?.durationMs??(tag==='drink'?800:action==='eat'?1250:900),detail}
}
validate(data)
export const catalog=new Map(data.catalog.map(row=>[row.id,resolve(row)]))
export function definition(id:string){
 const d=catalog.get(id)
 if(!d)throw Error('Нет определения '+id)
 return d
}
export const group=(tag:string)=>data.catalog.filter(v=>v.tag===tag).map(v=>v.id)
export const liquidMass=(id:string,ml:number)=>fuelTypes.includes(id)?ml*definition(id).massG/1000:ml
export function allowsLiquid(d:Definition,id:string){
 if(!d.liquidMl)return false
 if(d.id==='garage_07')return d.accepts?.includes(id)??false
 if(d.id==='camp_07')return fuelTypes.includes(id)||waterTypes.includes(id)
 if(d.id==='camp_15')return waterTypes.includes(id)
 return definition(id).tag==='drink'
}
export const shelfLife=(temperature:number)=>temperature<=-1?.03:temperature<=6?.2:temperature>=30?1.8:1
