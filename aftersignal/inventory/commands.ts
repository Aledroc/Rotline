import {roadCanFuelOption,roadCanFuelCheck} from './road-can-fuel.ts'
import {ridingBicycle} from '../worldgen/bicycle-state.ts'
import {solarAction,solarObject} from './solar-panel-state.ts'
import {filterDurationMs,filterReason,isFilterSupply} from './water-filter-state.ts'
import {baseClaimOption,baseBoardRoot} from './base-claim-state.ts'
import {campKit,campBound} from './camp-claim-shape.ts'
import {prepareCamp} from './camp-claim.ts'
import {cargoRepairOption,cargoRepairMs} from './cargo-damage-service.ts'
import {towCoupleOption} from '../worldgen/towing.ts'
import {wheelHardwareWork} from './wheel-hardware-service.ts'
import {fuelLineOption} from './fuel-line-service.ts'
import {fuelLinePrice} from '../worldgen/fuel-line.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {freeHands} from '../survival/model.ts'
import {emit} from '../sound/events.ts'
import type {World} from '../sim.ts'
import type {Ledger,Receipt,Request,Revision,Root,Thing} from './model.ts'
import {distance} from '../worldgen/spatial.ts'
import {bin,children,combine,inside,isItem,item,mass,move,pour,rootOf} from './ledger.ts'
import {readyActor} from './state.ts'
import {ground,limit,reservedWeapon,notify,onFoot,stow,updateCarry} from './actors.ts'
import {approachMs,reachables,refreshStorage,search} from './access.ts'
import {closeCase,decay} from './climate.ts'
import {definition} from './catalog.ts'
import {magazineSpec} from './magazine-spec.ts'
import {fillMagazine,looseRounds} from './magazine.ts'
import {duration} from '../characters/work.ts'
import {actionName,applyItem,extraItem} from './use.ts'
import {reason} from './reasons.ts'
import {recipeId,recipes,stewBatchId,reheatMealId} from './recipes.ts'
import {prepareCraft,finishCraft} from './craft.ts'
import {poweredCartRecipe} from './workshop-power-state.ts'
import {advanceWorkshopPower,releaseWorkshopPower,activeWorkshopOwner} from './workshop-power.ts'
import {cookingHeat} from './care.ts'
import {collectRain} from './rain-collector.ts'
import {bedFoldMs,bedAddMs,bedDetachMs} from './bedding.ts'
import {tentFoldMs} from './tent.ts'
import {marketHoldCheck,finishMarketHold} from './market.ts'
import {prepareBasket,finishBasket} from './market-basket.ts'
import {basketLimit,mixedOption} from './market-price.ts'

const operations=new Set(['MoveItem','Split','Combine','Pour','UseItem','Drop','TakeAll','Search','Dismantle',
 'Pin','Load','Unseal','Refill','Salvage','Retrieve','Trade','TradeBasket','MarketHold','Craft'])
const stringId=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=200
const positive=(n:number)=>Number.isSafeInteger(n)&&n>=1
const reference=(b:Revision)=>!!b&&stringId(b.id)&&Number.isSafeInteger(b.rev)&&b.rev>=0
export function validRequest(c:Request){
 if(!c||c.v!==1||!operations.has(c.type)||!stringId(c.commandId)||!positive(c.inputSeq)||!reference(c.from))return false
 if(c.to!==undefined&&!reference(c.to)||c.other!==undefined&&!reference(c.other))return false
 if(c.option!==undefined&&!stringId(c.option)||c.itemId!==undefined&&!stringId(c.itemId))return false
 if(c.count!==undefined&&(!positive(c.count)||c.count>100000))return false
 if(c.itemRev!==undefined&&(!Number.isSafeInteger(c.itemRev)||c.itemRev<0))return false
 if(c.point&&(!Number.isFinite(c.point.x)||!Number.isFinite(c.point.y)))return false
 if(c.type==='TradeBasket'){
  const rows=c.basket
  return Array.isArray(rows)&&rows.length>=1&&rows.length<=basketLimit&&new Set(rows.map(r=>r?.itemId)).size===rows.length&&rows.every(r=>!!r&&reference(r.from)&&stringId(r.itemId)&&Number.isSafeInteger(r.itemRev)&&r.itemRev>=0&&positive(r.count)&&r.count<=100000)&&!c.to&&!c.other&&!c.count&&!c.itemId&&c.itemRev===undefined&&!c.point&&typeof c.option==='string'&&(mixedOption(c.option)||Number.isSafeInteger(Number(c.option))&&Number(c.option)>0)
 }
 if(c.basket!==undefined)return false
 if(c.type==='MarketHold')return stringId(c.itemId)&&Number.isSafeInteger(c.itemRev)&&(c.option==='reserve'||c.option==='cancel')&&c.to===undefined&&c.other===undefined&&c.count===undefined&&c.point===undefined
 if(['Search','Dismantle','TakeAll'].includes(c.type))return true
 if(c.type==='Craft')return recipeId(c.option)&&stringId(c.itemId)&&Number.isSafeInteger(c.itemRev)&&!c.count&&!c.point&&(c.option===poweredCartRecipe?!!c.to&&!!c.other:!c.to&&!c.other)
 if(!c.itemId||c.type==='MoveItem'&&(!c.count||!c.to))return false
 if(['Pour','Combine','Load'].includes(c.type)&&!c.other)return false
 if(['Split','Pour'].includes(c.type)&&!c.count)return false
 return true
}
export const ref=({id,rev}:Revision):Revision=>({id,rev})
export const byCommand=(s:Ledger,id:string,cmd:string)=>s.receipts[id]?.find(v=>v.commandId===cmd)
function record(w:World,id:string,c:Request,code:string,message?:string,moved?:number){
 const s=w.store!,player=w.players[id],list=s.receipts[id]??=[]
 const previous=byCommand(s,id,c.commandId)
 if(previous)return previous
 const {allowed}=reachables(w,id)
 const visible=(id?:string)=>id&&allowed.has(id)?bin(s,id):undefined
 const from=visible(c.from.id),to=visible(c.to?.id),result:Receipt={
  commandId:c.commandId,code:code||'OK',state:s.rev,message:message||reason(code)||'Готово',moved,
  from:from?ref(from):undefined,to:to?ref(to):undefined,slots:[]}
 for(const b of [from,to])if(b)result.slots!.push({id:b.id,contents:b.contents.filter(id=>allowed.has(id))})
 list.push(result)
 if(list.length>64)list.shift()
 if(player)notify(w,id,result.message,code?3:2)
 return result
}
export function stopInventory(w:World,id:string,code='INTERRUPTED'){
 const p=w.players[id],active=p.packing
 if(!active)return
 if(active.craft?.recipe===poweredCartRecipe)releaseWorkshopPower(w,active.craft)
 delete p.packing
 const partial=active.intent.option==='pack-magazine'&&active.moved?reason(code)+' · вложено патронов: '+active.moved:undefined
 return record(w,id,active.intent,code,partial,active.moved)
}
type Context=ReturnType<typeof reachables>
function check(w:World,id:string,c:Request,ctx:Context,basketCode?:string){
 const p=w.players[id],s=w.store!
 if(!p.online||p.wake||p.job||p.push||p.swing||p.vital.job||p.vital.drag||p.vital.crateGrip||p.reloading||p.clearJam||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||p.hp<=0||inAnyVehicle(w,id)||ridingBicycle(w,id))return 'BUSY'
 if(c.type==='TradeBasket')return basketCode??prepareBasket(w,id,c,ctx.allowed).code
 if(c.type==='MarketHold')return marketHoldCheck(w,id,c,ctx.allowed)
 if(c.type==='Craft')return '' // exact private materials and target are verified by the craft plan
 if(c.type==='Search'||c.type==='Dismantle'){
  if((w.geo?.changes[c.from.id]?.rev??s.roots[c.from.id]?.rev??0)!==c.from.rev)return 'STALE_CONTAINER'
  const b=ctx.contacts.find(v=>v.id===c.from.id&&!!v.break===(c.type==='Dismantle')&&
   (v.section===undefined||v.section===Number(c.option??0)))
  if(!b||b.reason)return 'NO_ACCESS'
  if(c.type==='Dismantle'&&(c.option!=='spill'||p.carry.hands>0))return 'NEED_HANDS'
  return ''
 }
 for(const r of [c.from,c.to,c.other]){
  if(!r)continue
  if(!ctx.allowed.has(r.id))return 'NO_ACCESS'
  const b=bin(s,r.id)
  if(!b||b.rev!==r.rev)return 'STALE_CONTAINER'
  if(rootOf(s,b).kind==='market'&&c.type!=='Trade')return 'NO_ACCESS'
 }
 const from=bin(s,c.from.id)!,v=item(s,c.itemId??'')
 if(c.type==='Trade'&&!ctx.roots.some(b=>b.kind==='market'))return 'NO_ACCESS'
 if(c.type==='TakeAll'){
  if(rootOf(s,from).owner||rootOf(s,from).solar||!from.contents.length)return 'NO_ACCESS'
  return ''
 }
 if(!v||v.parent!==from.id||!ctx.allowed.has(v.id)||c.itemRev!==undefined&&v.rev!==c.itemRev)return 'STALE_CONTAINER'
 if(c.to&&s.roots[c.to.id]?.kind==='hands'&&c.to.id!==v.parent&&definition(v.definitionId).hands>freeHands(p))return 'NEED_HANDS'
 if(c.other&&!item(s,c.other.id))return 'NO_TARGET'
 if(c.type==='UseItem'&&roadCanFuelOption(c.option)){
  if(!Number.isSafeInteger(c.itemRev)||c.to||c.other||c.count||c.point)return 'STALE_CONTAINER'
  const why=roadCanFuelCheck(w,id,v,c.option);if(why)return why
 }
 if(c.type==='UseItem'&&isFilterSupply(v.definitionId)){
  if(p.carry.hands>=2&&rootOf(s,v).kind!=='hands')return 'NEED_HANDS'
  const target=c.other?item(s,c.other.id):undefined
  if(v.definitionId==='camp_09'&&target&&rootOf(s,target).owner!==id)return 'NO_ACCESS'
  const why=filterReason(v,target,!!(target&&rootOf(s,target).rain))
  if(why)return why
 }

 if(c.to&&s.roots[c.to.id]?.kind==='overflow')return 'NO_ACCESS'
 const solar=c.type==='UseItem'&&solarAction(c.option),solarRoot=rootOf(s,v)
 if(solar&&(!Number.isSafeInteger(c.itemRev)||v.definitionId!=='power_16'||(c.option==='solar-attach')!==!!c.other||c.to||c.count||c.point))return 'STALE_CONTAINER'
 if(solarRoot.solar&&!solar&&c.type!=='Pin')return 'Сначала отключите блок и сложите модуль'
 if(c.other&&rootOf(s,item(s,c.other.id)!).solar)return 'RESERVED'
 if(c.to&&rootOf(s,bin(s,c.to.id)!).solar)return 'RESERVED'
 const baseAction=c.type==='UseItem'&&baseClaimOption(c.option),largeRainAction=c.type==='UseItem'&&['collect-large-rain','rain-clean'].includes(c.option??'')
 if((baseAction&&(!Number.isSafeInteger(c.itemRev)||!['home_11',campKit].includes(v.definitionId)))||(largeRainAction&&(!Number.isSafeInteger(c.itemRev)||v.definitionId!=='camp_15'||!v.rainFrame)))return 'STALE_CONTAINER'
 const unmount=c.type==='UseItem'&&(solar&&solarRoot.object===solarObject&&c.option!=='solar-deploy'||largeRainAction&&rootOf(s,v).kind==='ground'||baseAction&&(c.option==='base-release'||c.option==='base-inspect')&&(v.storage?.kind==='board'||v.definitionId===campKit&&v.bound===campBound&&rootOf(s,v).object===baseBoardRoot)||c.option==='unmount-storage'&&v.storage?.wall||['tent-fold','tent-sleep'].includes(c.option??'')&&rootOf(s,v).tentYaw!==undefined&&v.definitionId==='camp_01'||['bed-fold','bed-detach','bed-sleep'].includes(c.option??'')&&rootOf(s,v).bedYaw!==undefined)
 if(['UseItem','Load','Salvage','Refill','Trade'].includes(c.type)&&rootOf(s,v).owner!==id&&c.type!=='Trade'&&!unmount)return 'NO_ACCESS'
 const takeLoaded=c.type==='UseItem'&&v.id===p.gunId&&definition(v.definitionId).tag==='ranged'&&!p.progress&&!p.reloading
 if(reservedWeapon(w,id,v)&&!(c.type==='Pin'||c.type==='UseItem'&&c.option==='empty'||takeLoaded))return 'BUSY'
 if(c.other&&reservedWeapon(w,id,item(s,c.other.id)!)&&c.type==='UseItem'&&definition(v.definitionId).action==='dismantle')return 'BUSY'
 if(c.type==='Split'&&(c.count??0)>=v.count)return 'BAD_COUNT'
 if(['MoveItem','Drop','Retrieve'].includes(c.type)&&(c.count??1)>v.count)return 'BAD_COUNT'
 return ''
}
function info(w:World,id:string,c:Request,ctx:Context){
 const s=w.store!,from=bin(s,c.from.id),v=item(s,c.itemId??'')
 const ms=from?approachMs(w,id,from):0
 if(c.type==='Search'||c.type==='Dismantle'){
  const option=ctx.contacts.find(a=>a.id===c.from.id&&!!a.break===(c.type==='Dismantle')&&
   (a.section===undefined||a.section===Number(c.option??0)))!
  return {ms:option.ms,label:option.label}
 }
 switch(c.type){
  case 'UseItem':if(roadCanFuelOption(c.option))return {ms:ms+duration(w.players[id],v!),label:'Заправить автомобиль из канистры'};if(solarAction(c.option)){const [duration,label]=({ 'solar-deploy':[4000,'Развернуть солнечный модуль'],'solar-attach':[2000,'Подключить резервный блок'],'solar-detach':[1800,'Отсоединить резервный блок'],'solar-clean':[2500,'Очистить солнечный модуль'],'solar-fold':[3000,'Сложить солнечный модуль']} as Record<string,[number,string]>)[c.option!];return {ms:ms+duration,label}}if(v&&isFilterSupply(v.definitionId)&&c.other){const target=item(s,c.other.id)!;return {ms:ms+filterDurationMs(v,target),label:actionName(v)}}if(c.option==='rain-clean'||c.option==='collect-large-rain')return {ms:ms+(c.option==='rain-clean'?2500:4000),label:c.option==='rain-clean'?'Очистить решётку':'Развернуть дождесборник'};if(baseClaimOption(c.option))return {ms:ms+(c.option==='base-inspect'?0:c.option==='base-release'?2500:4000),label:c.option==='base-inspect'?'Проверить убежище':c.option==='base-release'?(v?.definitionId===campKit?'Снять колышки лагеря':'Снять доску убежища'):(v?.definitionId===campKit?'Разметить лагерь':'Закрепить доску убежища')};if(cargoRepairOption(c.option))return {ms:cargoRepairMs,label:'Восстановить грузовой отсек'};if(towCoupleOption(c.option))return {ms:3000,label:'Закрепить буксирный трос'};{const hardware=wheelHardwareWork(c.option);if(hardware)return hardware;}if(fuelLineOption(c.option))return {ms:fuelLinePrice.ms,label:'Починить топливную линию'};if(typeof c.option==='string'&&(c.option.startsWith('["road-headlight",')||c.option.startsWith('["van-headlight",')))return {ms:9000,label:'Заменить лампу фары'};if(typeof c.option==='string'&&c.option.startsWith('["road-rear-glass",'))return {ms:18000,label:'Заменить заднее стекло'};if(typeof c.option==='string'&&c.option.startsWith('["road-front-glass",'))return {ms:18000,label:'Заменить лобовое стекло'};if(c.option==='van-body-service'||typeof c.option==='string'&&c.option.startsWith('["road-body",'))return {ms:18000,label:'Восстановить кузов'};if(c.option==='van-engine-service')return {ms:18000,label:'Обслужить двигатель'};if(c.option==='bed-add')return {ms:bedAddMs,label:'Добавить к постели'};if(c.option==='bed-detach')return {ms:bedDetachMs,label:'Снять с постели'};if(c.option==='bed-fold')return {ms:bedFoldMs,label:'Собрать постель'};if(c.option==='bed-sleep')return {ms:0,label:'Спать в постели'};if(c.option==='tent-fold')return {ms:tentFoldMs,label:'Сложить палатку'};if(c.option==='tent-sleep')return {ms:0,label:'Спать под тентом'};if(c.option==='collect-rain')return {ms:1400,label:'Поставить ведро под дождь'};if(c.option==='unmount-storage')return {ms:2500,label:'Снять полку'};return {ms:ms+(c.option==='pack-magazine'?500:duration(w.players[id],v!)),label:c.option==='pack-magazine'?(magazineSpec(v!.definitionId)?.clip?'Снарядить обойму':'Снарядить магазин'):c.option==='unpack-magazine'?'Извлечь патроны':actionName(v!)}
  case 'Refill':if(c.option==='station-petrol'||c.option==='station-diesel')return {ms:ms+2600,label:'Набрать топливо на АЗС'};return {ms:Math.max(ms,400),label:definition(v!.definitionId).name}
  case 'Pin':return {ms:0,label:'Отметка'}
  case 'Pour':return {ms:ms+Math.max(500,(c.count??1)*1.5),label:'Переливание'}
  case 'TakeAll':return {ms:400,label:'Забрать по очереди'}
  case 'TradeBasket':return {ms:400,label:'Подтверждённый обмен'}
  case 'MarketHold':return {ms:400,label:c.option==='cancel'?'Снять бронь лота':'Забронировать лот'}
  case 'Salvage':return {ms:ms+2700,label:'Разобрать вещь'}
  case 'Split':return {ms:250,label:'Разделить'}
  case 'Combine':return {ms:250,label:'Соединить'}
  case 'Unseal':return {ms:ms+250,label:'Защёлка кейса'}
  default:return {ms:Math.max(ms,400),label:definition(v!.definitionId).name}
 }
}
/** Hotkeys share the same access costs, object identity, animation and cancellation as the panel. */
export function shortcut(w:World,id:string,keys:string[]){
 const s=w.store!,ctx=reachables(w,id)
 const candidates=ctx.roots.filter(b=>b.owner===id).flatMap(b=>inside(s,b)).filter(v=>ctx.allowed.has(v.id)&&keys.includes(v.definitionId))
 const v=candidates.find(v=>v.active||v.fluid?.type.startsWith('drink_'))??candidates.find(v=>v.charge>0)??candidates[0]
 if(!v){notify(w,id,'Нет в рюкзаке · '+definition(keys[0]).name);return}
 const request:Request={type:'UseItem',v:1,itemId:v.id,itemRev:v.rev,inputSeq:w.t+1,
  from:ref(bin(s,v.parent)!),commandId:'quick-'+w.t+'-'+v.id+'-'+v.rev}
 return beginInventory(w,id,request)
}
export function beginInventory(w:World,id:string,c:Request):Receipt|undefined{
 if(!validRequest(c))return {commandId:'',code:'BAD_COMMAND',message:reason('BAD_COMMAND'),state:0}
 const p=readyActor(w,id),s=w.store!
 const past=byCommand(s,id,c.commandId)
 if(past)return past
 if(p.packing?.intent.commandId===c.commandId)return
 if(p.packing)return record(w,id,c,'BUSY')
 const ctx=reachables(w,id),code=check(w,id,c,ctx)
 if(code)return record(w,id,c,code)
 // The block's integer-Wh revision can change during an ordinary timed
 // retrieval. Disconnect at the start of an EXACT authorized removal,
 // never for a stale/failed request. Preview normal physical capacity,
 // release the existing job (including committed fraction), then refresh
 // only the refs changed by this synchronous unplug of the same block.
 if((c.type==='Retrieve'||c.type==='MoveItem')&&!c.other&&Number.isSafeInteger(c.itemRev)){
  const block=item(s,c.itemId??''),root=block&&s.roots[block.parent]
  const worker=block?.definitionId==='power_05'&&root?.id===c.from.id?activeWorkshopOwner(w,block,root):undefined
  if(worker&&block&&root){
   const dest=c.to&&bin(s,c.to.id),count=c.count??block.count
   const preview=c.type==='Retrieve'?stow(s,id,block,count,limit(p),true,p):
    dest&&!(isItem(dest)&&definition(dest.definitionId).accepts&&dest.definitionId!=='clinic_05')?move(s,block,dest,count,{limit:limit(p),preview:true}):{code:'Выберите «Установить питание»'}
   if(preview.code)return record(w,id,c,preview.code)
   stopInventory(w,worker,'Питание верстака прервано')
   c={...c,from:ref(root),itemRev:block.rev}
  }
 }
 const craft=c.type==='Craft'?prepareCraft(w,id,c,ctx.roots,ctx.allowed):undefined
 if(craft&&!craft.plan)return record(w,id,c,craft.code)
 const camp=c.type==='UseItem'&&item(s,c.itemId??'')?.definitionId===campKit&&(c.option==='base-main'||c.option==='base-post')?prepareCamp(w,id):undefined
 if(camp&&!camp.plan)return record(w,id,c,camp.code)
 const {ms,label}=craft?.plan?{ms:craft.ms!,label:craft.label!}:info(w,id,c,ctx)
 const job=p.packing={intent:structuredClone(c),label,start:w.t,until:w.t+Math.ceil(ms/50),origin:onFoot(p),hp:p.hp,...(craft?.plan?{craft:craft.plan}:{}),...(camp?.plan?{camp:camp.plan}:{})}
 if(c.type==='UseItem'&&c.option==='pack-magazine'){
  const mag=item(s,c.itemId!),spec=mag&&magazineSpec(mag.definitionId)
  if(spec&&mag)Object.assign(job,{moved:0,target:Math.min(c.count??spec.capacity,spec.capacity-(mag.magRounds??0))})
 }
 if(c.type==='TakeAll'){
  const priority=(v:Thing)=>p.pinned?.includes(v.id)?0:1
  const queue=children(s,bin(s,c.from.id)!).sort((a,b)=>priority(a)-priority(b)||mass(s,a)-mass(s,b)||a.id.localeCompare(b.id,'en'))
  Object.assign(job,{queue:queue.map(v=>v.id),moved:0})
 }
 if(ms===0)return advanceInventory(w,id,false)
}
function perform(w:World,id:string,c:Request,from:Root|Thing,v:Thing){
 const p=w.players[id],s=w.store!,dest=c.to?bin(s,c.to.id)!:undefined
 const other=c.other?item(s,c.other.id)!:undefined,max=limit(p)
 if(c.type==='MoveItem'&&dest&&isItem(dest)&&definition(dest.definitionId).accepts&&dest.definitionId!=='clinic_05')return {code:'Выберите «Установить питание»'}
 if(c.type==='MoveItem'&&dest)return move(s,v,dest,c.count!,{limit:max})
 if(c.type==='Split')return move(s,v,from,c.count!,{limit:max})
 if(c.type==='Combine')return {code:combine(s,v,other!),id:other!.id}
 if(c.type==='Pour')return {code:pour(s,v,other!,c.count!,max)}
 if(c.type==='Drop'){
  if(rootOf(s,from).owner!==id)return {code:'NO_ACCESS'}
  return move(s,v,ground(s,p),c.count??v.count)
 }
 if(c.type==='Retrieve')return stow(s,id,v,c.count??v.count,max,false,p)
 if(c.type==='Unseal')return {code:closeCase(w,v)}
 if(c.type==='Pin'){
  const pinned=new Set(p.pinned)
  if(pinned.has(v.id))pinned.delete(v.id)
  else pinned.add(v.id)
  p.pinned=[...pinned].slice(-60)
  return {code:''}
 }
 if(c.type==='UseItem')return applyItem(w,id,v,other,c)
 return extraItem(w,id,v,other,c)
}
export function advanceInventory(w:World,id:string,moving:boolean):Receipt|undefined{
 const p=w.players[id],s=w.store!,q=p.packing
 if(!q)return
 const c=q.intent
 if(moving||!p.online||p.hp<q.hp-.01||p.hp<=0||p.level!==q.origin.level||distance(p,q.origin)>.12)
  return stopInventory(w,id)
 // Expert batch and reheating require uninterrupted actual working heat.
 if((q.craft?.recipe===stewBatchId||q.craft?.recipe===reheatMealId)&&!cookingHeat(w,id))return stopInventory(w,id,'Нужен очаг или питание базы')
 if(q.craft?.recipe===poweredCartRecipe){const reason=advanceWorkshopPower(w,id,q.craft);if(reason)return stopInventory(w,id,reason)}
 if(w.t<q.until)return
 decay(w)
 const ctx=reachables(w,id),basket=c.type==='TradeBasket'?prepareBasket(w,id,c,ctx.allowed):undefined,code=check(w,id,c,ctx,basket?.code)
 if(code)return stopInventory(w,id,code)
 // An explicit transfer/treatment claims the already accrued rain before
 // moving or filtering. It is already a normal critical item transaction.
 if(['MoveItem','Retrieve','TakeAll','Pour','UseItem'].includes(c.type)){
  const roots=new Set([c.from,c.other,c.to].flatMap(ref=>{const b=ref&&bin(s,ref.id);return b?[rootOf(s,b)]:[]}))
  for(const root of roots)if(root.rain)collectRain(w,root,true)
 }
 const used=c.type==='UseItem'?s.items[c.itemId!]:undefined
 const sound=c.type==='Refill'&&c.option?.startsWith('station-')?'refuel':(c.option==='base-main'||c.option==='base-post'||c.option==='collect-rain'||c.option==='collect-large-rain')?'place':c.option==='unmount-storage'?'remove-shelf':used?(used.cooked||used.ration?'eat':definition(used.definitionId).action):c.type
 let result:{code:string,id?:string,message?:string}
 if(c.type==='TradeBasket'){
  result=basket?.plan?finishBasket(w,id,basket.plan):{code:'BAD_COMMAND'}
 }else if(c.type==='MarketHold'){
  result=finishMarketHold(w,id,c,ctx.allowed)
 }else if(c.type==='Craft'){
  result=q.craft?finishCraft(w,id,q.craft,ctx.allowed):{code:'BAD_COMMAND'}
 }else if(c.type==='Search'||c.type==='Dismantle'){
  result={code:search(w,id,c),message:c.type==='Search'?'Секция открыта':'Содержимое и материалы на полу'}
 }else if(c.type==='TakeAll'){
  const v=item(s,q.queue!.shift()!)
  if(!v||v.parent!==c.from.id)return stopInventory(w,id,'STALE_CONTAINER')
  result=stow(s,id,v,v.count,limit(p),false,p)
  if(!result.code){
   q.moved=(q.moved??0)+1
   c.from.rev=bin(s,c.from.id)!.rev
   result.message='Взято · '+q.moved
  }
 }else if(c.type==='UseItem'&&c.option==='pack-magazine'){
  const mag=item(s,c.itemId!)!,spec=magazineSpec(mag.definitionId)
  if(!spec)return stopInventory(w,id,'INCOMPATIBLE')
  if(p.carry.hands>=2&&rootOf(s,mag).kind!=='hands')return stopInventory(w,id,'NEED_HANDS')
  result={code:fillMagazine(w,id,mag,1)}
  if(!result.code){
   q.moved=(q.moved??0)+1
   c.from.rev=bin(s,mag.parent)!.rev;c.itemRev=mag.rev
   result.message='Вложено патронов: '+q.moved
   if(q.moved<(q.target??0)&&(mag.magRounds??0)<spec.capacity&&looseRounds(s,id,spec.round).length){
    q.label=(spec.clip?'Снарядить обойму':'Снарядить магазин')+' · '+q.moved+'/'+q.target
    q.start=w.t;q.until=w.t+10
    return
   }
  }
 }else result=perform(w,id,c,bin(s,c.from.id)!,item(s,c.itemId!)!)
 if(result.code)return stopInventory(w,id,result.code)
 updateCarry(w);refreshStorage(w)
 emit(w,{...onFoot(p),type:'use',action:q.craft?({boil:'boil',stew:'cook',stewBatch:'cook',reheatMeal:'cook',receiver:'repair',curtain:'sew',jacket:'sew',crate:'construct-crate',shelf:'construct-shelf',baseBoard:'construct-shelf',campStakes:'construct-shelf',rainTank:'construct-crate',rainFrame:'construct-crate',ration:'pack-ration',cartDonor:'dismantle',cartRepair:'repair',cartRepairPowered:'repair',dryProduce:'cook'}[q.craft.recipe]):c.type==='MarketHold'?'Trade':sound,t:w.t,...(q.craft?{radius:recipes[q.craft.recipe].noise}:{})})
 if(q.queue?.length){
  q.start=w.t;q.until=w.t+8;return
 }
 delete p.packing
 const answer=record(w,id,c,'',result.message,q.moved)
 if('id' in result&&result.id)answer.itemId=result.id
 return answer
}
