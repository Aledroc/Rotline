import {solarView} from './solar-panel.ts'
import {claimView} from './base-claim-state.ts'
import {cargoRepairView} from './cargo-damage-service.ts'
import {hardwareView} from './wheel-hardware-service.ts'
import {vanWheelView} from './van-wheel-service.ts'
import {vanBrakeView} from './van-brake-service.ts'
import {roadShockServiceView,vanShockServiceView} from './shock-service.ts'
import {roadMufflerServiceView,vanMufflerServiceView} from './muffler-service.ts'
import {vanHeadlightServiceView} from './van-headlight-service.ts'
import {roadHeadlightServiceView} from './road-headlight-service.ts'
import {roadRearGlassServiceView} from './road-rear-glass-service.ts'
import {roadFrontGlassServiceView} from './road-front-glass-service.ts'
import {roadGloveVehicle,openRoadGlove} from './road-lock.ts'
import {roadWheelServiceView} from './road-wheel-service.ts'
import {roadElectricalServiceView} from './road-electrical-service.ts'
import {roadCargoVehicle,openRoadCargo} from './road-cargo.ts'
import {roadSeat} from '../worldgen/road-vehicle-state.ts'
import {canReachVehicleBay,vehicleBayApproach,vehicleBayLocked,cargoOpenCue} from './van-cargo.ts'
import {roadWindowServiceView} from './road-window-service.ts'
import {vehicleWorkshopView} from './van-workshop-view.ts'
import {cookingHeat} from './care.ts'
import {armPain} from '../survival/conditions.ts'
import {emit} from '../sound/events.ts'
import {itemInsight} from '../characters/expertise.ts'
import {duration} from '../characters/work.ts'
import {bagDelay} from '../characters/growth.ts'
import {market,marketPreview,marketStock} from './market.ts'
import {visible,type World} from '../sim.ts'
import {distance} from '../worldgen/spatial.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {searchable,sections,materialize,vehicleStore} from '../interiors/supplies.ts'
import {syncFixtureStock,syncAllFixtureStock} from './fixture-stock.ts'
import {change,floorAt,sceneOf,type Position} from '../worldgen/scene.ts'
import {children,inside,bin,line,move,touch,issue,mass,used,volume} from './ledger.ts'
import {setLid} from './climate.ts'
import {ground,pockets,wear,carrying,rollDrops} from './actors.ts'
import type {InventoryView,Request,Root,Thing,Ledger} from './model.ts'

export const inReach=(w:World,id:string,to:Position)=>!roadSeat(w,id)&&distance(w.players[id],to)<=1.4&&visible(w,w.players[id],to,false)
type ViewRootIndex={store:Ledger,tick:number,rev:number,owner:Map<string,Root[]>,publicRoots:Root[]}
/** One actual ordered partition of the current ledger. Only used inside one
 * synchronous, read-only network fanout; no saved or cross-tick index. */
function viewRootIndex(w:World):ViewRootIndex{
 const s=w.store!,owner=new Map<string,Root[]>(),publicRoots:Root[]=[]
 for(const root of Object.values(s.roots)){
  if(typeof root.owner==='string'){
   const own=owner.get(root.owner);if(own)own.push(root);else owner.set(root.owner,[root])
  }
  if(!root.owner&&!root.unavailable&&(root.kind==='market'||root.kind==='vehicle'||root.kind==='ground'||root.kind==='remains'))publicRoots.push(root)
 }
 return {store:s,tick:w.t,rev:s.rev,owner,publicRoots}
}
function adjacentFrom(w:World,id:string,index?:ViewRootIndex){
 const p=w.players[id],s=w.store!,roots:Root[]=[],contacts:InventoryView['contacts']=[]
 if(roadSeat(w,id))return {roots,contacts}
 const near=nearbyFixtures(w,p)
 for(const v of near.filter(searchable)){
  const state=w.geo!.changes[v.id]??{},rev=state.rev??0
  if(v.key&&!state.unlocked){
   contacts.push({id:v.id,rev,label:v.name,ms:0,reason:'Заперто · удерживайте E'})
   continue
  }
  const slots=sections(v)
  const ids=s.searched[v.id]
  for(const [index,slot] of slots.entries()){
   const b=ids?s.roots[ids[index]]:undefined
   if(b?.unavailable)continue
   if(b?.opened&&b.open){roots.push(b);continue}
   contacts.push({id:v.id,rev,label:v.name+' · '+slot.name,ms:b?.opened?250:slot.ms,section:index})
  }
  if(ids?.some(k=>s.roots[k]?.opened)){
   contacts.push({id:v.id,rev,label:'Разобрать · '+v.name,ms:4000,break:true,...(s.refrigerators?.[v.id]?{reason:'Сначала снимите резервный блок'}:{})})
  }
 }
 for(const b of index?.publicRoots??Object.values(s.roots)){
  if(b.unavailable||b.owner)continue
  if(b.kind==='market'&&inReach(w,id,w.sites[2])){roots.push(b);continue}
  if(b.kind==='vehicle'&&vehicleBayApproach(w,id,b.id)){
   const road=roadCargoVehicle(w,b.id)??roadGloveVehicle(w,b.id)
   if(vehicleBayLocked(w,b.id)){contacts.push({id:b.id,rev:b.rev,label:b.label,ms:0,reason:road?'Автомобиль заперт · нужен ключ':'Фургон заперт · нужен ключ',...(road?{vehicle:true as const}:{})});continue}
   if(b.opened&&b.open)roots.push(b)
   else contacts.push({id:b.id,rev:b.rev,label:b.label,ms:b.opened?250:b.searchMs!,...(road?{vehicle:true as const}:{})})
  }else if((b.kind==='ground'||b.kind==='remains')&&b.where&&b.contents.length&&inReach(w,id,b.where))roots.push(b)
 }
 if(armPain(p)>=45)for(const contact of contacts)if(!contact.break&&contact.ms)contact.ms=Math.round(contact.ms*1.35)
 return {roots,contacts}
}
export function adjacent(w:World,id:string){return adjacentFrom(w,id)}
function reachableFrom(w:World,id:string,index?:ViewRootIndex){
 const s=w.store!,near=adjacentFrom(w,id,index)
 const pocketsHere=index?(index.owner.get(id)??[]).filter(b=>b.kind!=='loaded'):pockets(s,id)
 const roots=[...pocketsHere.filter(b=>b.kind!=='overflow'||b.contents.length),...near.roots]
 const allowed=new Set<string>()
 const add=(b:Root|Thing)=>{
  allowed.add(b.id)
  if('sealed' in b&&b.sealed)return
  for(const v of children(s,b))add(v)
 }
 for(const root of roots)add(root)
 return {roots,allowed,contacts:near.contacts}
}
export function reachables(w:World,id:string){return reachableFrom(w,id)}
export function view(w:World,id:string):InventoryView{return privateView(w,id)}
/** Construct once per synchronous network fanout. The first actual screen
 * stays byte-for-byte on the old scan, so no index cost for one screen. A
 * changed world tick/store/revision falls back to fresh native reads.
 * Callers must never carry this reader through an asynchronous mutation or
 * retain it across ticks; authoritative commands use ordinary reachables. */
export function inventoryViewPass(w:World){
 let index:ViewRootIndex|undefined,seen=0,tick=w.t,store=w.store,rev=store?.rev
 return (id:string)=>{
  if(tick!==w.t||store!==w.store||rev!==w.store?.rev){index=undefined;seen=0;tick=w.t;store=w.store;rev=store?.rev}
  if(++seen===1)return privateView(w,id)
  index??=viewRootIndex(w)
  return privateView(w,id,index)
 }
}
function privateView(w:World,id:string,index?:ViewRootIndex):InventoryView{
 const s=w.store!,p=w.players[id],{roots,allowed,contacts}=reachableFrom(w,id,index)
 const boardIds:string[]=[]
 const items=roots.flatMap(b=>inside(s,b)).filter(v=>allowed.has(v.id)).map(v=>{
  if(v.definitionId==='home_11')boardIds.push(v.id)
  const {source,...fields}=v
  return {...fields,contents:v.sealed?[]:v.contents.slice()}
 })
 const trader=allowed.has(market)
 const stock=trader?marketStock(s):undefined
 const quotes=stock?Object.fromEntries(items.flatMap(v=>{const offer=marketPreview(s,id,s.items[v.id],stock);return offer?[[v.id,offer] as const]:[]})):undefined
 const {packing:q}=p
 const sizes=Object.fromEntries([...roots,...items].map(row=>{
  const target=bin(s,row.id)!
  return [row.id,{massG:mass(s,target),volumeMl:'definitionId' in target?volume(s,target):used(s,target),
   info:'definitionId' in target?itemInsight(w,id,target):undefined,
   useMs:'definitionId' in target?duration(p,target)+approachMs(w,id,bin(s,target.parent)!):undefined}]
 }))
 return {sizes,rev:s.rev,roots:roots.map(b=>{
  const {profile,misses,infectedCorpse,...visible}=b
  return {...visible,...(b.solar?{solar:solarView(w,b)}:{}),contents:b.contents.slice()}
 }),items,near:w.drops.filter(b=>inReach(w,id,b)),carry:p.carry,personal:roots.filter(b=>b.owner===id).map(b=>b.id),
 workshop:vehicleWorkshopView(w,id),cargoRepair:cargoRepairView(w,id),roadShock:roadShockServiceView(w,id),vanShock:vanShockServiceView(w,id),vanBrake:vanBrakeView(w,id),vanWheel:vanWheelView(w,id),vanHardware:hardwareView(w,id,true),roadHardware:hardwareView(w,id),roadMuffler:roadMufflerServiceView(w,id),vanMuffler:vanMufflerServiceView(w,id),roadService:roadElectricalServiceView(w,id),roadWheel:roadWheelServiceView(w,id),roadWindow:roadWindowServiceView(w,id),roadFrontGlass:roadFrontGlassServiceView(w,id),roadRearGlass:roadRearGlassServiceView(w,id),roadHeadlight:roadHeadlightServiceView(w,id),vanHeadlight:vanHeadlightServiceView(w,id),craftHeat:cookingHeat(w,id),quotes,trader:trader?s.market?.cash:undefined,money:p.marketCredit??0,pinned:p.pinned??[],alerts:(p.notes??[]).slice(-4),contacts,baseClaims:claimView(s,id,boardIds),solarDeploy:!!sceneOf(w)&&w.region!=='training',
 ...(q?{work:{commandId:q.intent.commandId,label:q.label,start:q.start,until:q.until}}:{})}
}
export function search(w:World,id:string,intent:Request){
 const s=w.store!,p=w.players[id],{from:r}=intent,vehicle=s.roots[r.id]
 if(vehicle?.kind==='vehicle'){
  if(vehicle.rev!==r.rev)return 'STALE_CONTAINER'
  if(!canReachVehicleBay(w,id,vehicle.id)||intent.type!=='Search')return 'NO_ACCESS'
  const was=vehicle.open
  vehicleStore(w,vehicle)
  const road=roadCargoVehicle(w,vehicle.id)
  const glove=roadGloveVehicle(w,vehicle.id)
  if(road)openRoadCargo(w,road)
  else if(glove)openRoadGlove(w,glove)
  else if(w.geo&&vehicle.id==='van/trunk'&&!was)cargoOpenCue(w)
  return ''
 }
 const v=nearbyFixtures(w,p).find(a=>a.id===r.id),f=floorAt(w,p)
 const state=w.geo?.changes[r.id]??{}
 if((state.rev??0)!==r.rev)return 'STALE_CONTAINER'
 if(!f||!v||!searchable(v)||state.broken||v.key&&!state.unlocked)return 'NO_ACCESS'
 if(intent.type==='Dismantle'){
  if(s.refrigerators?.[v.id])return 'Сначала выключите холодильник и снимите резервный блок'
  if(intent.option!=='spill'||!s.searched[v.id]?.some(key=>s.roots[key]?.opened))return 'NO_ACCESS'
  const floor=ground(s,v.stand,'После разбора')
  for(const b of materialize(w,f,v)){
   for(const thing of children(s,b)){
    const result=move(s,thing,floor,thing.count,{internal:true})
    if(result.code)return result.code
   }
   b.unavailable=true;b.open=false;touch(s,b)
  }
  const tool=carrying(s,id,'melee_01')
  if(tool)wear(s,tool,3)
  const material=['basket','table','nightstand','desk','wardrobe','shelf'].includes(v.kind)?'build_01':'salvage_11'
  for(let i=0;i<2;i++)issue(s,floor,material,1,w.t)
  issue(s,floor,'salvage_12',2,w.t)
  change(w,v.id,{broken:true,empty:true,open:false})
  w.noise={...v.stand,end:w.t+56}
  emit(w,{...v.stand,type:'crack',t:w.t})
  rollDrops(w)
  return ''
 }
 const index=Number(intent.option??0)
 if(!Number.isSafeInteger(index)||index<0||index>=sections(v).length)return 'BAD_COMMAND'
 const bins=materialize(w,f,v)
 const target=bins[index]
 if(!target)return 'NOT_FOUND'
 target.opened=true
 for(const b of bins)setLid(w,b,true)
 syncFixtureStock(w,v.id,true)
 return ''
}
export function reachableBin(w:World,id:string,key:string){
 const s=w.store!,{allowed}=reachables(w,id)
 const b=bin(s,key)
 if(!b||!allowed.has(key))return
 return b
}
export function approachMs(w:World,id:string,b:Root|Thing){
 const path=line(w.store!,b),root=path.at(-1) as Root
 if(root.owner!==id)return 400
 if(path.length>1)return 1200*bagDelay(w.players[id])
 return root.kind==='belt'?250:root.kind==='pocket'?450:root.kind==='hands'?0:400
}
export function refreshStorage(w:World){
 const s=w.store!
 syncAllFixtureStock(w)
 for(const body of w.dead.slice()){
  if(body.root&&!body.down&&!body.converted&&!body.carrier&&!s.roots[body.root].contents.length){
   delete s.roots[body.root];w.dead.splice(w.dead.indexOf(body),1)
  }
 }
}

