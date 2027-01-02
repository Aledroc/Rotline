import {catalog,group,definition,fuelTypes} from './catalog.ts'
import {stream} from '../worldgen/spatial.ts'
import type {Fixture,Interior} from '../interiors/model.ts'
import type {FixtureKind} from '../interiors/presets.ts'

export type Choice={weight:number,ids:string[]}
export type Table={nonEmpty:number,min:number,max:number,choices:Choice[]}
// The original seeded auto tables retain precisely their existing order;
// the new physical glass stock uses a separate additive stream at first search.
const oldAuto=group('auto').filter(id=>definition(id).number<=20)
// Craft-only outdoor claim kit must not change any original seeded draws.
const oldCamp=group('camp').filter(id=>id!=='camp_16')
const choice=(weight:number,...sources:string[]):Choice=>({weight,ids:sources.flatMap(x=>x.includes('_')?[x]:x==='auto'?oldAuto:x==='camp'?oldCamp:group(x))})
const table=(nonEmpty:number,min:number,max:number,...choices:Choice[]):Table=>({nonEmpty,min,max,choices})
const hands=['tools_02','tools_03','tools_04','tools_13','tools_14']
const paper=['paper_01','paper_05','paper_06','paper_14','pocket_09','pocket_10']
const personal=['pocket_05','pocket_06','pocket_07','pocket_08','pocket_11','pocket_12','pocket_13','pocket_14']
const carts=['carry_01','carry_02','carry_03','carry_04','carry_05','carry_06','carry_07','carry_08','carry_09','carry_10','carry_11']
const parts=oldAuto.filter(d=>!['auto_14','auto_16'].includes(d))
const light=['power_13','power_14']
export const profiles={
 patient:table(.75,1,3,choice(40,...personal),choice(25,'snack'),choice(20,'wash'),choice(15,'paper','home_13')),
 treatment_cart:table(.9,2,5,choice(35,'med_01'),choice(25,'med_02'),choice(15,'med_03'),choice(10,'med_04'),choice(10,'med_05'),choice(5,'clinic_04')),
 cold_store:table(.8,1,3,choice(35,'clinic_12'),choice(45,'clinic_06'),choice(20,'clinic_05')),
 duty_desk:table(.85,1,4,choice(45,...paper),choice(20,'power_01'),choice(15,...light),choice(10,'signal_02'),choice(10,'pocket_04')),
 staff:table(.7,1,3,choice(35,'guard'),choice(20,'melee_03'),choice(15,'signal_02'),choice(15,...light),choice(15,'wash_08','power_01','med_03')),
 secure_locker:table(.8,1,2,choice(40,'ranged_01','ranged_02','ranged_05'),choice(35,'ammo_01','ammo_02','ammo_08','ammo_09'),choice(15,'guard'),choice(10,'utility_09')),
 garage_shelf:table(.78,2,4,choice(40,...parts),choice(20,'tools'),choice(20,...fuelTypes),choice(20,'garage_01','garage_02','garage_06','garage_12','salvage_14','salvage_16')),
 fridge:table(.88,2,6,choice(55,'fresh'),choice(30,'drink'),choice(15,'cans')),
 glove:table(.68,1,3,choice(30,...paper),choice(25,...personal),choice(15,...light),choice(15,'snack'),choice(15,...hands)),
 trunk:table(.65,1,4,choice(45,'garage'),choice(15,...carts),choice(25,'wash','camp'),choice(15,'tools','guard','med')),
 service:table(.75,1,3,choice(40,'power'),choice(25,'signal'),choice(20,'tools'),choice(15,'salvage')),
 infirmary:table(.88,1,4,choice(55,'med'),choice(25,...group('clinic').filter(k=>!['clinic_05','clinic_06','clinic_12'].includes(k))),choice(20,'wash')),
 sterile:table(1,1,1,choice(60,'med_02'),choice(30,'med_03'),choice(10,'med_05')),
 technical:table(.81,1,4,choice(35,'tools'),choice(30,'salvage'),choice(15,'melee'),choice(20,'build')),
 pantry:table(.81,1,4,choice(40,'pantry'),choice(25,'cans'),choice(20,'snack'),choice(15,'drink')),
 table:table(.89,1,2,choice(55,'kitchen'),choice(20,'drink'),choice(25,'pantry','snack')),
 wardrobe:table(.85,1,4,choice(50,'wear'),choice(20,'guard'),choice(15,...carts),choice(15,'wash')),
 papers:table(.9,1,3,choice(65,'paper'),choice(20,...personal),choice(15,'signal_05','signal_06','signal_08')),
 luggage:table(.75,1,3,choice(35,...carts),choice(25,'wear'),choice(15,...personal),choice(25,'snack')),
 garden:table(.7,1,4,choice(70,'farm'),choice(20,'camp'),choice(10,'build')),
 camping:table(.8,1,4,choice(55,'camp'),choice(15,'carry'),choice(10,'melee'),choice(20,'utility')),
 sporting:table(.59,1,2,choice(35,'ranged_06','ranged_09','ranged_10'),choice(45,'ammo_03','ammo_06','ammo_07','ammo_11'),choice(20,'camp')),
 supply:table(.65,1,3,choice(35,'ammo'),choice(30,'guard'),choice(15,'ranged'),choice(20,'utility')),
 garage_bulk:table(.82,1,4,choice(50,'auto'),choice(40,'garage'),choice(10,'tools')),
 warehouse:table(.78,1,4,choice(35,'build'),choice(25,'salvage'),choice(15,'home'),choice(5,'carry_12','cartpart_01'),choice(20,'tools')),
 cleaning:table(.76,1,3,choice(75,'wash'),choice(15,'wear'),choice(10,'home_02','home_03')),
 domestic:table(.74,1,3,choice(40,'home'),choice(15,'wash'),choice(15,...personal),choice(15,'wear'),choice(15,'kitchen')),
 neutral:table(.55,1,2,choice(50,'wash_08','home_16','home_13'),choice(25,'paper_02','paper_03'),choice(25,'snack','drink_01')),
 access:table(.65,1,1,choice(35,'pocket_01'),choice(25,'pocket_03'),choice(40,...paper)),
 // New role-specific stock tables. Keep the original chapter-06 examples
 // and inventory-1 seed stream intact; these only resolve unsearched fixtures.
 produce_display:table(.85,1,4,choice(65,'fresh'),choice(20,'snack','pantry'),choice(15,'drink')),
 shop_counter:table(.76,1,2,choice(55,'paper_02','paper_03','paper_04','paper_06','pocket_10'),choice(30,'pocket_05','pocket_06','pocket_08'),choice(15,'power_01','power_02','wash_07')),
 pharmacy_counter:table(.84,1,3,choice(40,'med_01','med_02','med_03','med_05','med_10'),choice(45,'paper_02','paper_06','pocket_10'),choice(15,'wash_07','power_01')),
 dispatch_counter:table(.8,1,3,choice(65,'paper_01','paper_02','paper_06','pocket_10','pocket_13'),choice(20,'pocket_05','pocket_06'),choice(15,'power_01','utility_03')),
 provisions_bulk:table(.82,2,4,choice(35,'pantry'),choice(25,'cans'),choice(20,'drink'),choice(20,'home_05','carry_10')),
 hardware_bulk:table(.8,1,4,choice(40,'build'),choice(25,'salvage'),choice(15,'tools'),choice(20,'home_05','carry_09','carry_10')),
 warehouse_bulk:table(.79,2,4,choice(35,'build'),choice(25,'salvage'),choice(15,'home_05','carry_09','carry_10'),choice(5,'carry_12','cartpart_01'),choice(20,'tools','home_02','home_03','home_04')),
 postal_parcel:table(.78,1,3,choice(45,'carry_06','carry_04','carry_10','home_05'),choice(25,'paper_06','pocket_10','paper_02','paper_04'),choice(20,'wear'),choice(10,'wash_01','snack_06')),
 // GDD05 ordinary sports hall / relief supplies. The pre-existing outdoor
 // sporting table is a different role and must not be changed or reused here.
 sports_relief:table(.8,1,3,choice(50,'drink_01','drink_02','drink_11'),choice(20,'carry_04','carry_03'),choice(20,'guard_06','guard_07','guard_12'),choice(10,'wash_02','wash_07'))
}
export type Profile=keyof typeof profiles
const types:Partial<Record<FixtureKind,Profile>>={
 trolley:'treatment_cart',duty:'duty_desk',pharmacy:'cold_store',tray:'sterile',medicine:'infirmary',
 maintenance:'service',parts:'garage_shelf',nightstand:'patient',pantry:'pantry',cold:'fridge',lockbox:'secure_locker',
 table:'table',workbench:'technical',desk:'papers',locker:'wardrobe',wardrobe:'wardrobe',files:'papers',hooks:'access',
 till:'shop_counter',roll:'cleaning',pack:'luggage',pallet:'warehouse',rescue:'camping',dryer:'cleaning',basket:'domestic'
}
export function profileOf(f:Interior,v:Fixture):Profile{
 const use=f.program.kind,zone=f.zones.find(z=>z.id===v.room),room=zone?.openKind??zone?.kind
 if(use==='unknown'||use==='abandoned')return 'neutral'
 // Canonical existing sports_centre role, only its actual sports, shower
 // and stock storage. Materialized roots are never redrawn by materialize().
 if(use==='sports_centre'&&['gym','shower','stock'].includes(room??'')&&['locker','pack','shelf','basket','pallet'].includes(v.kind))return 'sports_relief'
 // These explicit semantic variants exist only on new v3 fixture IDs.
 if(v.semantic==='linen')return 'cleaning'
 if(v.semantic==='produce-display')return 'produce_display'
 if(v.semantic==='display'||v.semantic==='reserve')return use==='hardware'?'hardware_bulk':v.semantic==='reserve'?'provisions_bulk':'pantry'
 if(v.kind==='till'){
  if(use==='pharmacy'||room==='dispensing')return 'pharmacy_counter'
  if(use==='post_office'||use==='station'||room==='mail'||room==='ticket')return 'dispatch_counter'
  if(['supermarket','convenience','shop','hardware','fuel','restaurant'].includes(use)||room==='groceries'||room==='counter')return 'shop_counter'
  return 'papers'
 }
 if(['shelf','basket','pallet','parts','pack'].includes(v.kind)){
  if((use==='supermarket'||use==='convenience')&&['loading','warehouse'].includes(room??''))return 'provisions_bulk'
  if(use==='warehouse'&&['loading','warehouse'].includes(room??''))return 'warehouse_bulk'
  if(use==='hardware'&&['loading','parts','stock','tools'].includes(room??''))return 'hardware_bulk'
  if(use==='post_office'&&['mail','sorting','warehouse'].includes(room??''))return 'postal_parcel'
 }
 if(v.kind==='locker'&&['police','fire_station','hospital'].includes(use))return 'staff'
 if(v.kind==='parts'&&room==='barn')return 'garden'
 if(v.kind==='pallet'&&['garage','car_repair'].includes(use))return 'garage_bulk'
 if(['shelf','basket','pallet'].includes(v.kind)){
  if(room==='garden'||room==='barn')return 'garden'
  if(room==='bath'||room==='utility'||room==='linen')return 'cleaning'
  if(room==='workshop'||room==='tools')return 'technical'
  if(room==='groceries'||room==='loading'||room==='pantry'||room==='cooler')return 'pantry'
  if(room==='dispensing')return 'infirmary'
  if(['garage','parts'].includes(room??''))return 'garage_bulk'
  if(room==='warehouse')return 'warehouse'
  if(room==='switchboard'||room==='server')return 'service'
  if(use==='sports'||use==='outdoor')return 'sporting'
 }
 return types[v.kind]??'domestic'
}
export type StockContext={
 history?:string,closed?:boolean,portable?:boolean,training?:boolean,season?:string,volume?:number,
 maxMass?:number,maxLength?:number,blocked?:Set<string>,allowWeapons?:boolean,areaHit?:boolean
}
export type Pick={id:string,count:number,damage:number}
export function usableTable(t:Table){
 return t.choices.reduce((a,x)=>a+x.weight,0)===100&&t.choices.every(c=>c.weight>0&&c.ids.every(d=>catalog.has(d)))&&
 t.nonEmpty>0&&t.nonEmpty<=1&&t.min>=1&&t.max>=t.min
}
export function chance(table:Table,context:StockContext){
 const {history,closed,portable}=context
 return Math.min(1,table.nonEmpty*(history==='looted'?closed?.8:.3:
  history==='evacuation'&&portable?.5:history==='headquarters'&&closed?1.12:1))
}
const duplicates=new Set(['ranged_01','clinic_05','clinic_06','clinic_12','power_05','pocket_02'])
function matches(id:string,ctx:StockContext){
 return !(ctx.training&&duplicates.has(id)||ctx.allowWeapons===false&&id.startsWith('ranged_')||
  ctx.blocked?.has(id)||ctx.season==='winter'&&['fresh_04','fresh_05','fresh_16'].includes(id))
}
export const matchingAmmo=['ammo_01','ammo_02','ammo_04','ammo_04','ammo_01','ammo_03','ammo_05','ammo_05','ammo_06','ammo_07']
export function draw(seed:string,key:string,profile:Profile,ctx:StockContext={}):(Pick|null)[]{
 const rand=stream(seed,'inventory-1',key)
 const table=profiles[profile]
 if(rand()>=chance(table,ctx))return []
 const n=table.min+Math.floor(rand()*(table.max-table.min+1))
 const weights=table.choices.map(g=>({...g,ids:g.ids.filter(id=>matches(id,ctx))})).filter(g=>g.ids.length)
 const sum=weights.reduce((a,b)=>a+b.weight,0)
 let volume=ctx.volume??1e9,mass=ctx.maxMass??1e9,gun=''
 const rows:(Pick|null)[]=[]
 for(let i=0;i<n;i++){
  let slot:Pick|null=null
  for(let tries=0;tries<6&&sum;tries++){
   let k=rand()*sum
   const ids=weights.find(c=>(k-=c.weight)<0)!.ids
   let id=ids[Math.floor(rand()*ids.length)]
   if(gun&&(id.startsWith('ranged_')||id.startsWith('ammo_')))id=matchingAmmo[definition(gun).number-1]
   if(!matches(id,ctx))continue
   const d=definition(id),pack=fuelTypes.includes(d.id)?definition(id==='garage_08'?'garage_07':'camp_07'):d
   const bulk=profile==='provisions_bulk'&&['pantry','cans','snack'].includes(d.tag)||
    ['hardware_bulk','warehouse_bulk'].includes(profile)&&['build','salvage'].includes(d.tag)
   const count=d.tag==='ammo'&&d.number<=7?3+Math.floor(rand()*9):bulk&&d.stack>1?Math.min(d.stack,2+Math.floor(rand()*5)):1
   const grams=pack.massG*count+(pack===d?0:d.massG)
   if(grams>mass||pack.volumeMl*count>volume||pack.lengthMm>(ctx.maxLength??5000))continue
   slot={id,count,damage:ctx.history==='accident'&&ctx.areaHit&&rand()<.55?15+Math.floor(rand()*61):0}
   mass-=grams;volume-=pack.volumeMl*count
   if(d.tag==='ranged')gun=id
   break
  }
  rows.push(slot)
 }
 if(gun)for(const slot of rows)if(slot?.id.startsWith('ammo_')){
  slot.id=matchingAmmo[definition(gun).number-1]
  slot.count=Math.max(1,Math.min(slot.count,Math.floor(45/definition(slot.id).volumeMl)))
 }
 return rows
}
