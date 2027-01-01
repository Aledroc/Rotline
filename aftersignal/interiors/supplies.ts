import {rimDefs} from '../worldgen/wheel-hardware-state.ts'
import {mufflerDefs} from '../worldgen/vehicle-exhaust.ts'
import {rearGlassDefs} from '../worldgen/road-rear-glass.ts'
import {frontGlassDefs} from '../worldgen/road-front-glass.ts'
import type {World} from '../sim.ts'
import type {Fixture,Interior} from './model.ts'
import type {Ledger,Root} from '../inventory/model.ts'
import {definition,fuelTypes} from '../inventory/catalog.ts'
import {addRoot,children,issue,fluid,mass,used,touch} from '../inventory/ledger.ts'
import {collect,ground,notify,onFoot,rollDrops} from '../inventory/actors.ts'
import {draw,profileOf,type Pick,type Profile,type StockContext} from '../inventory/profiles.ts'
import {cargoFor,fillCargo,type Cargo} from '../inventory/cargo.ts'
import {syncFixtureStock} from '../inventory/fixture-stock.ts'
import {ageStock,setLid} from '../inventory/climate.ts'
import {change,sceneOf} from '../worldgen/scene.ts'
import {stream} from '../worldgen/spatial.ts'
import {palette} from './presets.ts'
import {advanceLocalFridge} from '../inventory/refrigerator.ts'

export const searchable=(v:Fixture)=>!v.binding&&(['store','work'].includes(palette[v.kind].action)||!!v.grants)
const surface=new Set(['desk','table','workbench','till','tray','duty'])
const deep=new Set(['locker','wardrobe','files','lockbox','basket','pack','parts','trolley','pharmacy'])
export function sections(v:Fixture){
 if(v.kind==='pack')return [{name:'Карман',ms:600},{name:'Багаж',ms:2400}]
 if(v.kind==='lockbox')return [{name:'Защищённая секция',ms:2400}]
 if(surface.has(v.kind))return [{name:'Поверхность',ms:250},{name:'Ящик',ms:2400}]
 const list=[{name:'Полка',ms:1200}]
 if(deep.has(v.kind))list.push({name:'Дальняя секция',ms:2400})
 return list
}
export function filled(s:Ledger,key:string){
 return (s.searched[key]??[]).some(id=>s.roots[id]?.contents.length)
}
export function rolledItem(s:Ledger,root:Root,row:Pick,t:number){
 const isFuel=fuelTypes.includes(row.id)
 const v=issue(s,root,isFuel?row.id==='garage_08'?'garage_07':'camp_07':row.id,row.count,t)
 if(isFuel)v.fluid=fluid(row.id,1000)
 v.source=root.id;v.durability-=row.damage
 if(row.damage){v.dirt=Math.ceil(row.damage/2);v.wet=Math.floor(row.damage/3)}
 return v
}
/** The placement of a suitcase is tied to a building, not to the order in which rooms are visited. */
export function activateHistory(w:World,owner:string){
 const s=w.store,plan=sceneOf(w)?.plans.get(owner)
 if(!s||!plan||plan.level!==0||Object.hasOwn(s.history,plan.building))return
 s.history[plan.building]=plan.history
 if(plan.history!=='evacuation'||!plan.access||!['house','apartments','detached','terrace'].includes(plan.kind))return
 const b=ground(s,plan.access,'Оставленный чемодан'),v=issue(s,b,'carry_06')
 issue(s,v,'wear_01');issue(s,v,'paper_14')
 rollDrops(w)
}
export function fixtureStockContext(w:World,f:Interior,v:Fixture):StockContext{
 const plan=sceneOf(w)!.plans.get(f.id)!,closed=!!v.key||['files','wardrobe','lockbox','locker','pharmacy','parts'].includes(v.kind)
 const accident=Math.floor(stream(w.store!.seed,'damage-room',f.id)()*f.zones.length)
 return {history:plan.history,closed,training:w.region==='training',
  portable:v.kind==='pack'&&['house','apartments','detached','terrace'].includes(plan.kind),
  volume:v.kind==='nightstand'?10000:v.kind==='pallet'?1000000:180000,maxMass:v.kind==='nightstand'?8000:150000,
  maxLength:v.kind==='nightstand'?485:v.kind==='pallet'?2500:1550,areaHit:f.zones[accident]?.id===v.room,
  allowWeapons:f.program.kind!=='unknown',season:w.region.endsWith('~polar')?'winter':'autumn'}
}
/** Add one finite compatible physical spare only to a newly materialized
 * actual garage shelf/parts pallet, after original deterministic stock. Old
 * searched stores and original inventory-1 RNG never change or reroll. */
export function stockFrontGlass(s:Ledger,key:string,profile:Profile,ctx:StockContext,roots:Root[]){stockFixedGlass(s,key,profile,ctx,roots,frontGlassDefs,'windshield-stock-v1',.18,.55,.38)}
export function stockRearGlass(s:Ledger,key:string,profile:Profile,ctx:StockContext,roots:Root[]){stockFixedGlass(s,key,profile,ctx,roots,rearGlassDefs,'rear-glass-stock-v1',.13,.45,.28)}
export function stockMufflers(s:Ledger,key:string,profile:Profile,ctx:StockContext,roots:Root[]){stockFixedGlass(s,key,profile,ctx,roots,[mufflerDefs[0],mufflerDefs[2]],'muffler-stock-v1',.12,.42,.26)}
export function stockRims(s:Ledger,key:string,profile:Profile,ctx:StockContext,roots:Root[]){stockFixedGlass(s,key,profile,ctx,roots,[rimDefs[0],rimDefs[2]],'rim-stock-v1',.13,.45,.28)}
function stockFixedGlass(s:Ledger,key:string,profile:Profile,ctx:StockContext,roots:Root[],defs:readonly string[],seed:string,looted:number,bulk:number,shelf:number){
 if(profile!=='garage_shelf'&&profile!=='garage_bulk'||ctx.training)return
 const rand=stream(s.seed,seed,key),chance=ctx.history==='looted'?looted:profile==='garage_bulk'?bulk:shelf
 if(rand()>=chance)return
 const fit=defs.flatMap(id=>{const d=definition(id),r=roots.find(b=>d.lengthMm<=b.lengthMm&&used(s,b)+d.volumeMl<=b.capacityMl&&mass(s,b)+d.massG<=b.maxLoadG);return r?[{id,r}]:[]});if(!fit.length)return
 const {id,r}=fit[Math.floor(rand()*fit.length)],item=issue(s,r,id);item.source=r.id;item.durability=Math.floor(72+rand()*29);touch(s,item)
}
function populate(w:World,key:string,profile:Profile,ctx:StockContext,roots:Root[],guarantee?:string,cargo?:Cargo){
 const s=w.store!
 const rows=draw(s.seed,key,profile,ctx)
 let i=guarantee?1:0
 for(const [index,row] of rows.entries()){
  const root=roots[Math.min(i++,roots.length-1)]
  if(!row){(root.misses??=[]).push(index);continue}
  rolledItem(s,root,row,0)
 }
 if(cargo)fillCargo(s,roots,key,cargo,ctx)
 if(rows.some(Boolean)){stockFrontGlass(s,key,profile,ctx,roots);stockRearGlass(s,key,profile,ctx,roots);stockMufflers(s,key,profile,ctx,roots);stockRims(s,key,profile,ctx,roots)}
 roots.forEach(r=>{r.tableVersion=2;r.profile=profile;ageStock(w,r)})
}
export function materialize(w:World,f:Interior,v:Fixture){
 const s=w.store!,state=w.geo!.changes[v.id]??{}
 if(s.searched[v.id])return s.searched[v.id].map(id=>s.roots[id])
 if(state.broken||v.key&&!state.unlocked||!searchable(v))return []
 activateHistory(w,f.id)
 const ctx=fixtureStockContext(w,f,v),cold=v.kind==='cold'||v.kind==='pharmacy'
 const roots=sections(v).map(({name,ms},i)=>{
  const root=addRoot(s,'sec/'+v.id+'/'+i,cold?'fridge':'furniture',v.name+' · '+name,{
   capacityMl:ctx.volume,lengthMm:ctx.maxLength,maxLoadG:ctx.maxMass,object:v.id,where:onFoot(v.face),
   searchMs:ms,opened:false,open:false,slot:i.toString()
  })
  if(cold){
   root.cold=6000
   if(f.id===w.sites[0].plan)root.slot='base'
  }
  return root
 })
 s.searched[v.id]=roots.map(r=>r.id)
 // A pre-v11 emptied fixture is final. Never refill it on migration.
 if(state.empty){roots.forEach(r=>r.opened=true);return roots}
 let guaranteed=v.grants
 if(guaranteed){
  const key=issue(s,roots[0],'pocket_03')
  key.keyOwner=guaranteed
 }else if(v.kind==='trolley'&&w.region==='training'){
  guaranteed='lesson'
  issue(s,roots[0],'med_02')
 }
 const profile=profileOf(f,v)
 if(!guaranteed||roots.length>1)populate(w,v.id,profile,ctx,roots,guaranteed,cargoFor(profile,f,v))
 const shift=f.walls.find(e=>e.key?.endsWith('/shift'))?.key
 const flat=f.walls.find(e=>e.key?.endsWith('/flat'))?.key
 for(const root of roots)for(const thing of children(s,root)){
  if(thing.definitionId==='pocket_04'&&shift)thing.keyOwner=shift
  if(thing.definitionId==='pocket_01'&&flat)thing.keyOwner=flat
 }
 return roots
}
export function seedVehicleStore(w:World,b:Root,profile:Profile){
 if(!b.tableVersion)populate(w,b.id,profile,{volume:b.capacityMl,maxLength:b.lengthMm,maxMass:b.maxLoadG,training:w.region==='training'},[b])
}
export function vehicleStore(w:World,b:Root){
 seedVehicleStore(w,b,b.id.endsWith('glove')?'glove':'trunk')
 b.opened=true;setLid(w,b,true)
}
export function quickTake(w:World,id:string,f:Interior,v:Fixture,index=0){
 const roots=materialize(w,f,v),target=roots[index]
 if(!target||target.unavailable)return
 target.opened=true
 for(const b of roots)setLid(w,b,true)
 const names=collect(w,id,target,false)
 syncFixtureStock(w,v.id,true)
 const remaining=roots.some(b=>!b.unavailable&&(!b.opened||b.contents.length>0))
 if(names.length||!target.contents.length)notify(w,id,(names.length?'Взято · '+names.join(', '):'Секция пуста')+
  (v.grants&&index===0?' · '+(v.grants.endsWith('/flat')?'квартира':'служебный замок')+' · этаж '+(v.level+1):'')+
  (remaining?' · I  Остальные секции':''))
}
export function fixtureLid(w:World,v:Fixture,open:boolean){
 const s=w.store!
 if(s.refrigerators?.[v.id])advanceLocalFridge(w,v.id)
 for(const k of s.searched[v.id]??[])setLid(w,s.roots[k],open)
 change(w,v.id,{open})
}
