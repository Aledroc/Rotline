import {ridingBicycle} from '../worldgen/bicycle-state.ts'
import {stretcherPermissionChoice,setStretcherPermission,stretcherLoadChoice,loadStretcher,stretcherAidAccess,stretcherRearAccess,unloadStretcher,revokeStretcherPermission,stretcherLoadActive} from './stretcher.ts'
import {roadStretcher} from '../worldgen/road-vehicle-state.ts'
import {leaveMemorial,memorialCandidate,usableChalk} from './memorial.ts'
import {cabinAidGate,sameCabinAid} from './cabin-aid.ts'
import {caseSpot,dist,visible,type World} from '../sim.ts'
import {emit} from '../sound/events.ts'
import {duration} from '../characters/work.ts'
import {level,practice,talent,workTime} from '../characters/growth.ts'
import {discharge} from '../inventory/loadout.ts'
import {care,drain,useUnit} from '../inventory/care.ts'
import {notify,onFoot,owned,updateCarry,type Hero} from '../inventory/actors.ts'
import {item,line,rootOf,touch} from '../inventory/ledger.ts'
import {definition,waterTypes} from '../inventory/catalog.ts'
import {actionName} from '../inventory/verbs.ts'
import type {Thing} from '../inventory/model.ts'
import {armPain,waterSupply} from './conditions.ts'
import {movable,releaseDrag,revive} from './lifecycle.ts'
import {clamp,freeHands,zones,type Procedure,type Treatment} from './model.ts'
import {declineKey,patientInterrupted,patientPose} from './care-session.ts'
import {clinicReady,clinicReach,nearClinic,consumeClinicVisit} from '../community/clinic.ts'
import {medicalStation} from './medical-station.ts'
import {syncFixtureStock} from '../inventory/fixture-stock.ts'

export type CareChoice={key:string,op:Procedure,title:string,ms:number,reason?:string,item?:string,source?:'station',sourceLabel?:string}
type Option=CareChoice & {subject?:string,rev?:number}
const canSee=(w:World,id:string,who:string)=>{const a=w.players[id],q=w.players[who];return !!a&&!!q&&(a===q||a.hp>0&&(q.online||q.vital.down)&&!q.vital.deceased&&(roadStretcher(w,who)?!!stretcherRearAccess(w,id,who):dist(a,q)<=1.4&&visible(w,a,q,false)))}
const base=(w:World,p:Hero)=>dist(p,w.sites[0])<2&&visible(w,p,w.sites[0],false)
export function atClinic(w:World,p:Hero){
 if(w.campaign.clinic)return clinicReady(w)&&clinicReach(w,p)
 return [w.sites[4],caseSpot(w)].some(a=>dist(a,p)<=1.4&&visible(w,p,a,false))||
  w.sent&&!w.spoiled&&base(w,p)
}
function usedChance(w:World,p:Hero){
 return w.rules.mode==='silence'&&p.vital.saved
}
export function urgent(p:Hero){
 const severity=(i:number)=>{
  const z=p.body[i]
  return z.loss*1000+(z.complication??0)+z.trauma+z.pain
 }
 const press=p.vital.pressure
 if(press!==undefined)return press
 return p.body.reduce((best,_,i)=>severity(i)>severity(best)?i:best,1)
}
export function available(w:World,id:string,who=id,zone=1):Option[]{
 const p=w.players[id],q=w.players[who],options:Option[]=[],s=w.store!
 if(!p?.online||p.vital.deceased||!q||!canSee(w,id,who)||!Number.isInteger(zone)||!q.body[zone])return options
 if(ridingBicycle(w,id)||ridingBicycle(w,who))return [{key:'bike-denied/'+who+'/'+zone,op:'treat',title:'Первая помощь',ms:0,reason:'Сначала сойдите с велосипеда'}]
 if(p.vital.crateGrip||q.vital.crateGrip)return [{key:'crate-denied/'+who+'/'+zone,op:'treat',title:'Первая помощь',ms:0,reason:'Сначала поставьте ящик'}]
 const gate=cabinAidGate(w,id,who)
 if(gate&&'reason' in gate)return [{key:'cabin-denied/'+who+'/'+zone,op:'treat',title:'Первая помощь в салоне',ms:0,reason:gate.reason}]
 const cabin=gate&&'cabin' in gate?gate.cabin:undefined
 const b=p.vital,fallen=q.vital.down,self=who===id,z=q.body[zone]
 const stock=owned(s,id).filter(v=>v.durability>0&&!line(s,v).some(k=>'sealed' in k&&k.sealed))
 const find=(d:string)=>stock.find(v=>v.definitionId===d)
 const add=(op:Procedure,title:string,ms:number,reason?:string,v?:Thing,subject?:string,sourceLabel?:string)=>{
  const rev=v?.rev??(subject?s.roots[subject]?.rev:0)
  const key=[b.life,b.revision,who,q.vital.life,fallen?.at,zone,z.episode,op,v?.id,rev,subject].join('/')+(cabin?'/'+JSON.stringify(cabin):'')
  options.push({key,op,title:cabin?'В салоне · '+title:title,ms,reason,item:v?.id,subject,rev,...(sourceLabel?{source:'station' as const,sourceLabel}:{})})
 }
 if(b.drag){if(self)add('drop','Оставить тело',0);return options}
 if(fallen){
  const strict=usedChance(w,q)?'Стабилизация недоступна — шанс уже использован. Нужен полноценный отдых.':''
  if(self){
   const kit=fallen.loadout.kit?item(s,fallen.loadout.kit):undefined
   add('signal','Тихо позвать на помощь',0,(fallen.signal??-60)>w.t-60?'Подождите 3 с':undefined)
   const permission=stretcherPermissionChoice(w,id);if(permission)add('stretcher-permission',permission.label,0,undefined,undefined,permission.subject)
   if(roadStretcher(w,id))return options // no self-revival in a moving/closed berth
   add('self','Самопомощь',10000,strict||(b.selfUsed?'Уже использовано в этой вылазке':
    !kit||rootOf(s,kit).id!==fallen.root?'Заранее отметьте комплект стабилизации звёздочкой в рюкзаке':undefined),kit)
   if(w.rules.mode==='first'&&(w.region==='training'||!w.region))add('neighbour','Вызвать соседей · долг 1 порция галет',6000,
    strict||(b.neighbour?'Соседи уже помогали':Object.values(w.players).some(a=>a!==p&&a.online&&!a.vital.deceased)?'Только в одиночном обучении':undefined))
  }else{
   const kit=find('clinic_07'),mounted=roadStretcher(w,who),duration=workTime(p,'medicine',6000)*(level(p,'medicine')>=7?.8:1)
   if(mounted){const a=stretcherAidAccess(w,id,who);if(a){
    const hands=freeHands(p)<2?'Освободите обе руки':undefined
    add('help','Стабилизировать и снять с носилок · комплект',duration,strict||a.reason||hands||(!kit?'Нужен комплект стабилизации':undefined),kit,a.subject)
    add('stretcher-unload','Снять с носилок',2000,a.reason||hands,undefined,a.subject)
   }}else {
    add('help','Стабилизировать · комплект',duration,strict||(!kit?'Нужен комплект стабилизации':!freeHands(p)?'Освободите руки':undefined),kit)
    const load=stretcherLoadChoice(w,id,who);if(load)add('stretcher-load','Погрузить на носилки',2000,load.reason,undefined,load.subject)
   }
  }
  return options
 }
 if(p.hp<=0)return []
 const busy=!freeHands(p)?'Освободите руки':undefined
 if(self){
  if(b.pressure!==undefined)add('release','Освободить руку',0)
  else if(z.loss>=.5)add('pressure','Удерживать рану · потеря −70%',0,busy)
 }
 const station=cabin?undefined:medicalStation(w,p,q),treated=new Set<string>()
 const personal=stock.map(item=>({item,root:undefined,fixture:undefined}))
 for(const supply of [...personal,...(station?.stock??[])]){
  const {item:v,root,fixture}=supply
  const marker=(root?'station/':'personal/')+v.definitionId
  const d=definition(v.definitionId),a=d.action
  if(treated.has(marker)||!['med','clinic'].includes(d.tag)||cabin&&!['dress','compress','patch','wipe'].includes(a))continue
  if(a==='dress'||a==='compress'||a==='patch'||a==='wipe'){
   if(!z.loss&&!(z.bandaged&&(z.complication||z.bandageWet||z.kind==='burn')))continue
   if(z.loss>.18&&d.id!=='med_14'||z.loss>.03&&(a==='wipe'||a==='patch'))continue
  }else if(a==='pain'){if(!z.pain)continue}
  else if(a==='cleanTool'||a==='clean'||a==='coolWound'||a==='burn'){
   if(!z.trauma&&!z.pain&&!z.complication||a==='burn'&&z.kind!=='burn')continue
  }else if(a==='splint'){if(zone<6||!z.trauma||(q.support??0)>w.t)continue}
  else if(a==='fever'){if(!q.fever)continue}
  else if(a==='rehydrate'){if(q.water>=100)continue}
  else continue
  treated.add(marker)
  add('treat',actionName(v)+' · '+d.name,Math.round(duration(p,v)*(root?.id?.startsWith('sec/') ? .85 : 1)),busy,v,root?.id,fixture?.name)
 }
 if(station&&!options.some(x=>x.source==='station')&&(z.loss||z.trauma||z.pain||z.complication)){
  add('treat','Общий запас · '+station.room,0,station.missing,undefined,undefined,station.room)
 }
 if(z.loss&&!options.some(o=>o.op==='treat'&&o.item&&['dress','wipe','patch','compress'].includes(definition(s.items[o.item].definitionId).action)))
  add('treat','Остановить кровотечение',0,z.loss>.18?'Нужен перевязочный набор':'Нужен бинт'+(z.loss<=.03?' или салфетка':''))
 if(!self)return options
 if(b.syndrome&&w.t>=b.syndrome.symptoms&&!b.syndrome.strict){
  add('clinic','Обратиться в клинику',6000,atClinic(w,p)?undefined:w.campaign.clinic?
   nearClinic(w,id)?'Перевязочная не готова · E: припасы':'Подойдите к фельдшеру Лампе':
   'Подойдите к медпункту или аптечному блоку')
  const ration=find('pantry_07')
  const dispatch=find('signal_01')||base(w,p)&&w.radio&&w.charge
  const radio=stock.find(v=>v.definitionId==='signal_02'&&v.charge>=2)
  add('medic',dispatch?'Встретить медика по сводке · галеты':'Вызвать передвижного медика · галеты',12000,
   !ration?'Нужна порция галет':!(dispatch||radio)?'Нужен приёмник или заряженная рация':undefined,ration,dispatch?undefined:radio?.id)
 }
 if(p.cleanliness){
  const soap=find('wash_01'),water=cleanWater(stock)
  add('wash','Вымыться · мыло и 100 мл воды',3000,!soap?'Нужно мыло':!water?'Нужна чистая вода':busy,soap)
 }
 if(w.settlement.debt){
  const ration=find('pantry_07')
  add('settle','Вернуть долг соседям · галеты',1200,!base(w,p)?'Подойдите к прачечной':!ration?'Нужна порция галет':undefined,ration)
 }
 const body=w.dead.find(a=>a.root&&movable(a)&&dist(a,p)<=1.4&&visible(w,p,a,false))
 const chalk=stock.find(usableChalk),memorial=memorialCandidate(w,id,chalk)
 if(memorial)add('memorial','Оставить памятную отметку · '+memorial.record.call+' · мел −10%',1800,memorial.reason,chalk,memorial.subject)
 if(body)add('drag','Перенести тело · грязь +10',1000,armPain(p)>=70?'Сильная травма руки':p.carry.hands||b.pressure!==undefined?'Освободите обе руки':undefined,undefined,body.root)
 return options
}
function cleanWater(stock:Thing[]){
 return stock.find(v=>v.fluid&&waterTypes.includes(v.fluid.type)&&v.fluid.quality>=80&&v.fluid.ml>=100)
}
/** Only the actual patient gets the right to refuse one current helper's
 * treatment. Private health view: no item ids, inventory or remote details. */
export function incomingAid(w:World,id:string){
 const p=w.players[id],active:{helper:string,call:string,label:string,zone:number,start:number,until:number,key:string}[]=[]
 if(!p)return active
 for(const [helper,a] of Object.entries(w.players)){
  const j=a.vital.job
  if(helper===id||!a.online||!j||j.who!==id||j.victimLife!==p.vital.life||
     (j.op!=='help'&&j.op!=='treat'&&j.op!=='stretcher-load'&&j.op!=='stretcher-unload')||!canSee(w,helper,id)||!sameCabinAid(w,helper,id,j.cabin))continue
  active.push({helper,call:a.profile.call,label:j.label,zone:j.zone!,start:j.start,until:j.until,
   key:declineKey(id,helper,j)})
 }
 return active
}
function declineAid(w:World,id:string,key:string){
 const selected=incomingAid(w,id).find(x=>x.key===key)
 if(!selected)return false
 const a=w.players[selected.helper]
 if(a.vital.job?.op==='stretcher-load')revokeStretcherPermission(w,id,false)
 delete a.vital.job;a.vital.revision++;w.settlement.changes++
 notify(w,selected.helper,w.players[id].profile.call+' · отказ от помощи')
 notify(w,id,'Помощь отклонена · предмет не потрачен')
 return true
}
export function healthView(w:World,id:string,who?:string,index=-1){
 const p=w.players[id]
 const people=Object.keys(w.players).filter(k=>canSee(w,id,k))
 const target=who&&people.includes(who)?who:id,q=w.players[target]
 const zone=Number.isInteger(index)&&q.body[index]?index:urgent(q)
 const list=available(w,id,target,zone)
 const actions=list.map(({key,op,title,ms,reason,source,sourceLabel})=>({key,op,title,ms,reason,source,sourceLabel}))
 const water=base(w,p)?waterSupply(w):undefined
 const medical=p.role==='medic'||level(p,'medicine')>=3
 const forecast=level(p,'medicine')>=3
 const journal=w.settlement.records.slice(-10).reverse().map(({call,reason,at,last,turn,read,marked})=>({call,reason,at,last,turn,read:!!read,...(marked?{markAt:marked.at,markBy:marked.by}:{})}))
 return {people,who:target,zone,actions,water,medical,forecast,journal,incoming:incomingAid(w,id)}
}
export type HealthView=ReturnType<typeof healthView>
export function startAid(w:World,id:string,who:string,zone:number,key:string){
 const p=w.players[id]
 if(!p?.online||ridingBicycle(w,id)||ridingBicycle(w,who)||!Object.hasOwn(w.players,who)||typeof key!=='string')return false
 if(who===id&&key.startsWith('decline:'))return declineAid(w,id,key)
 const b=p.vital
 if(b.crateGrip||w.players[who]?.vital.crateGrip||b.job||p.job||p.packing||p.reloading||p.clearJam||p.cycleWeapon||p.singleLoad||p.longReload||p.magPrep||p.push||p.swing||p.wake){notify(w,id,'BUSY');return false}
 const gate=cabinAidGate(w,id,who);if(gate&&'reason' in gate){notify(w,id,gate.reason);return false}
 const cabin=gate&&'cabin' in gate?gate.cabin:undefined
 const q=w.players[who]
 const choice=available(w,id,who,zone).find(o=>o.key===key)
 if(!choice||choice.reason){notify(w,id,choice?.op.startsWith('stretcher-')?'Условия помощи изменились':choice?.reason??'Условия помощи изменились');return false}
 const {op,title,item:instance,rev,ms,subject}=choice
 const v=instance?item(w.store!,instance):undefined
 const job:Treatment={op,label:title,who,zone,item:instance,rev,object:subject,from:v?.parent,
  start:w.t,until:w.t+Math.ceil(ms/50),origin:onFoot(p),hp:p.hp,revision:b.revision,
  life:b.life,episode:q.body[zone].episode,downAt:q.vital.down?.at,victimLife:q.vital.life,
  ...(who!==id?{patientPose:patientPose(q)}:{}),...(cabin?{cabin}:{})}
 b.job=job
 if(who!==id&&ms)notify(w,who,p.profile.call+' · оказывает помощь · H')
 if(!ms)advanceAid(w,id,false)
 return true
}
function complete(w:World,id:string,r:Treatment){
 const p=w.players[id],s=w.store!,b=p.vital,who=r.who!,q=w.players[who],zone=r.zone!,target=q.body[zone]
 if(b.life!==r.life||q.vital.life!==r.victimLife||q.vital.down?.at!==r.downAt||
  b.revision!==r.revision||r.episode!==target.episode||!canSee(w,id,who)||!sameCabinAid(w,id,who,r.cabin))return 'NO_ACCESS'
 const v=r.item?item(s,r.item):undefined
 if(r.item&&(!v||r.rev!==v.rev||v.parent!==r.from))return 'STALE_CONTAINER'
 const ok=available(w,id,who,zone).find(a=>a.op===r.op&&a.item===r.item&&a.subject===r.object)
 if(!ok||ok.reason)return ok?.reason??'Условия помощи изменились'
 switch(r.op){
  case 'pressure':b.pressure=zone;break
  case 'release':delete b.pressure;break
  case 'signal':
   b.down!.signal=w.t
   for(const [other,a] of Object.entries(w.players))if(a.online&&a!==p&&
     (w.rules.mode!=='silence'||visible(w,p,a)||owned(s,other,'signal_02').some(v=>v.charge>0)))
    a.mark={...onFoot(p),label:'Нужна помощь · '+p.profile.call,until:w.t+160}
   emit(w,{...onFoot(p),type:'radio',radius:4,t:w.t})
   break
  case 'stretcher-permission':if(!setStretcherPermission(w,id,r.object!))return 'Условия погрузки изменились';break
  case 'stretcher-load':if(!loadStretcher(w,id,who,r.object!))return 'Условия погрузки изменились';break
  case 'stretcher-unload':if(!unloadStretcher(w,id,who,r.object!))return 'Освободите безопасный выход сзади';break
  case 'neighbour':case 'self':case 'help':{
   if(r.op==='help'&&roadStretcher(w,who)&&!unloadStretcher(w,id,who,r.object!))return 'Освободите безопасный выход сзади'
   if(r.op==='neighbour'){b.neighbour=true;w.settlement.debt++}
   else useUnit(s,v!)
   if(r.op==='self')b.selfUsed=true
   if(!revive(w,who,talent(p,'medicine',2,1)?27:20))throw Error('Пострадавший потерян')
   if(r.op==='help')practice(w,id,{skill:'medicine',op:'revive',object:who+'/'+q.vital.life+'/'+r.downAt,source:'Стабилизация',kind:'expert'})
   break
  }
  case 'treat':{
   const source=r.object?s.roots[r.object]:undefined
   const error=care(w,id,v!,undefined,String(zone),who)
   if(error)return error
   if(source?.object)syncFixtureStock(w,source.object)
   if(id!==who)notify(w,who,p.profile.call+' · '+zones[zone]+' · помощь оказана')
   break
  }
  case 'drag':{
   const body=w.dead.find(a=>a.root===r.object),root=s.roots[r.object!]
   if(!body||!movable(body)||root.rev!==r.rev)return 'NO_ACCESS'
   root.unavailable=true;touch(s,root);body.carrier=id;b.drag=body.root
   p.cleanliness=clamp((p.cleanliness??0)+10)
   break
  }
  case 'memorial':{const error=leaveMemorial(w,id,r.object,v!);if(error)return error;break}
  case 'drop':releaseDrag(w,p);break
  case 'wash':{
   const water=cleanWater(owned(s,id).filter(x=>!line(s,x).some(t=>'sealed' in t&&t.sealed)))
   if(!water||!drain(s,water,100))return 'NO_STOCK'
   useUnit(s,v!);p.cleanliness=clamp((p.cleanliness??0)-65);break
  }
  case 'settle':useUnit(s,v!);w.settlement.debt--;break
  case 'medic':case 'clinic':
   if(r.op==='clinic'&&w.campaign.clinic){const error=consumeClinicVisit(w,id);if(error)return error}
   if(r.op==='medic'){
    if(r.object&&!discharge(w,id,s.items[r.object],2))return 'NO_CHARGE'
    useUnit(s,v!)
   }
   delete b.syndrome;p.fever=0
   break
 }
 if(r.op!=='stretcher-permission')emit(w,{...onFoot(p),type:'use',action:r.op==='treat'&&v?definition(v.definitionId).action:r.op,radius:2,t:w.t})
 updateCarry(w)
 return ''
}
export function advanceAid(w:World,id:string,moving:boolean){
 const p=w.players[id],b=p.vital,job=b.job
 if(!job)return
 const q=w.players[job.who!]
 const interrupted=job.op==='stretcher-load'&&!stretcherLoadActive(w,id,job.who!,job.object!)?'Помощь прервана · условия изменились':!sameCabinAid(w,id,job.who!,job.cabin)?'Помощь прервана · движение или места изменились':q&&job.patientPose?patientInterrupted(job,q):''
 if(!interrupted&&!moving&&p.online&&p.hp>=job.hp-.01&&dist(p,job.origin)<=.12&&job.origin.level===p.level&&q&&canSee(w,id,job.who!)){
  if(w.t<job.until)return
  const error=complete(w,id,job)
  if(job.op!=='stretcher-permission')notify(w,id,error||job.label+' · готово')
  if(error&&job.who!==id)notify(w,job.who!,'Помощь не завершена')
 }else{
  notify(w,id,interrupted||'Помощь прервана')
  if(q&&job.who!==id)notify(w,job.who!,'Помощь прервана')
 }
 delete b.job;b.revision++;w.settlement.changes++
}
