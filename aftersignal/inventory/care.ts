import {practice,talent} from '../characters/growth.ts'
import {definition,tickHour,waterTypes} from './catalog.ts'
import {bin,consume,move,touch} from './ledger.ts'
import {carrying,grant,owned,wear,type Hero} from './actors.ts'
import {freshness} from './climate.ts'
import {change} from '../worldgen/scene.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {palette} from '../interiors/presets.ts'
import type {World} from '../sim.ts'
import type {Ledger,Thing} from './model.ts'

const increase=(n:number,v:number)=>Math.min(100,n+v)
const decrease=(n:number,v:number)=>Math.max(0,n-v)
export function useUnit(s:Ledger,v:Thing){
 if(definition(v.definitionId).detail?.charges&&v.charge>1){
  v.charge--;touch(s,v)
 }else consume(s,v)
}
export function drain(s:Ledger,v:Thing,ml:number){
 if(!v.fluid||ml<1||v.fluid.ml<ml)return false
 v.fluid.ml-=ml
 if(!v.fluid.ml)delete v.fluid
 touch(s,v)
 return true
}
function beverage(w:World,id:string,ml:number){
 return owned(w.store!,id).find(v=>v.fluid&&waterTypes.includes(v.fluid.type)&&v.fluid.ml>=ml&&v.fluid.quality>=80)
}
export function refill(w:World,id:string,v:Thing){
 const s=w.store!,d=definition(v.definitionId),f=v.fluid
 if(!d.liquidMl||v.definitionId==='garage_07'||f&&f.type!=='drink_01')return 'INCOMPATIBLE'
 const sink=nearbyFixtures(w,w.players[id]).find(a=>palette[a.kind].action==='water')
 if(!sink)return 'Подойдите к крану'
 const amount=w.geo!.changes[sink.id]?.water??3000
 const ml=Math.min(d.liquidMl-(f?.ml??0),amount)
 if(ml<=0)return amount?'NO_VOLUME':'NO_STOCK'
 const old=f?.ml??0
 const total=ml+old
 const quality=((f?.quality??0)*old+ml*50)/total
 v.fluid={type:'drink_01',quality,ml:total,tempC:((f?.tempC??16)*old+16*ml)/total,warm:f?.warm??0}
 change(w,sink.id,{water:amount-ml});touch(s,v)
 return ''
}
export function drink(w:World,id:string,v:Thing){
 const s=w.store!,p=w.players[id],f=v.fluid
 if(!f)return refill(w,id,v)
 if(!f.type.startsWith('drink_'))return 'INCOMPATIBLE'
 if(f.quality<80)return 'Техническая вода · очистите фильтром или вскипятите'
 if(freshness(v)==='spoiled')return 'WARM'
 if(p.water>=100)return 'NO_NEED'
 const ml=Math.min(100,f.ml)
 drain(s,v,ml)
 p.water=increase(p.water,ml*.04)
 if(!waterTypes.includes(f.type))p.food=increase(p.food,ml*.015)
 if(f.type==='drink_10')p.alertness=increase(p.alertness,ml*.06)
 return ''
}
function eat(w:World,id:string,v:Thing){
 const s=w.store!,p=w.players[id],d=definition(v.definitionId)
 if(p.food>=100)return 'NO_NEED'
 if(freshness(v)==='spoiled')return 'WARM'
 const boost=p.bonus&&p.bonus.until>w.t?p.bonus.food:0
 p.food=increase(p.food,Math.min(28,d.food+(v.cooked?6:0)+(v.prepared??0)+boost))
 delete p.bonus
 useUnit(s,v)
 if(d.tag==='cans')grant(w,id,'salvage_12')
 return ''
}
function portion(s:Ledger,v:Thing){
 if(v.count===1)return v
 const r=move(s,v,bin(s,v.parent)!,1)
 return s.items[r.id!]
}
export function nourishment(w:World,id:string,v:Thing,other?:Thing):string|undefined{
 const s=w.store!,p=w.players[id],d=definition(v.definitionId)
 const warm=Math.hypot(w.sites[0].x-p.x,w.sites[0].y-p.y)<=1.4&&w.power&&w.charge>0||(p.heatUntil??0)>w.t
 if(v.cooked)return eat(w,id,v)
 const target=other??owned(s,id).find(x=>x!==v&&['fresh','cans','pantry'].includes(definition(x.definitionId).tag))
 switch(d.action){
  case 'drink':return drink(w,id,v)
  case 'eat':
  case 'openCan':return eat(w,id,v)
  case 'opener':{
   const can=other??owned(s,id).find(x=>definition(x.definitionId).tag==='cans')
   if(!can||!can.definitionId.startsWith('cans_'))return 'Нужны консервы'
   const code=eat(w,id,can)
   if(!code)wear(s,v,1)
   return code
  }
  case 'cook':{
   if(freshness(v)==='spoiled')return 'WARM'
   const pan=carrying(s,id,'kitchen_01')??carrying(s,id,'kitchen_02')
   if(!pan)return 'Нужна кастрюля или сковорода'
   if(!warm)return 'Нужен очаг или питание базы'
   const meal=portion(s,v)
   meal.cooked=true;meal.warm=0;meal.born=w.t;meal.aged=w.t;meal.tempC=65
   wear(s,pan,.5);touch(s,meal)
   return ''
  }
  case 'season':
  case 'bake':
  case 'cookTool':{
   if(!target||target===v||!['fresh','cans','pantry'].includes(definition(target.definitionId).tag))return 'Нужен продукт'
   if(freshness(target)==='spoiled'||(target.prepared??0)>=6)return 'NO_NEED'
   const meal=portion(s,target)
   meal.prepared=(meal.prepared??0)+(d.action==='bake'?5:3)
   touch(s,meal)
   if(d.action==='cookTool')wear(s,v,1)
   else useUnit(s,v)
   return ''
  }
  case 'mix':
  case 'brew':{
   if(d.action==='brew'&&!warm)return 'Разожгите очаг'
   const vessel=beverage(w,id,200)
   if(!vessel)return 'Нужно 200 мл чистой воды'
   drain(s,vessel,200)
   p.water=increase(p.water,8)
   p.alertness=increase(p.alertness,d.action==='brew'?9:2)
   if(v.definitionId==='pantry_11')p.book.coffeeAt=w.t
   p.food=increase(p.food,d.action==='mix'?9:2)
   useUnit(s,v);return ''
  }
  case 'boil':
  case 'filter':{
   const vessel=other??owned(s,id).find(x=>x.fluid&&x.fluid.quality<80)
   if(!vessel?.fluid||!waterTypes.includes(vessel.fluid.type)||vessel.fluid.quality>=80)return 'Нужна ёмкость с технической водой'
   if(d.action==='boil'&&!warm)return 'Нужен очаг'
   vessel.fluid.quality=100
   if(d.action==='boil')vessel.fluid.tempC=95
   touch(s,vessel)
   if(d.id==='camp_09')useUnit(s,v)
   else wear(s,v,2)
   return ''
  }
 }
}
function mostHurt(p:Hero,number?:string){
 const i=Number(number)
 if(Number.isSafeInteger(i)&&i>=0&&p.body[i])return p.body[i]
 const score=(a:Hero['body'][number])=>a.loss*1000+a.trauma+a.pain
 return p.body.reduce((a,b)=>score(a)>=score(b)?a:b)
}
export function care(w:World,id:string,v:Thing,other?:Thing,zone?:string):string|undefined{
 const s=w.store!,p=w.players[id],d=definition(v.definitionId)
 const target=mostHurt(p,zone)
 const helped=()=>{
  if(target.treated||!target.trauma&&!target.loss)return
  target.treated=true
  practice(w,id,{skill:'medicine',op:'treat',object:p.body.indexOf(target)+'/'+(target.episode??0),
   source:d.name,kind:target.loss>=.18||target.trauma>=25?'expert':undefined})
 }
 const wash=(action:string)=>{
  const which=other??owned(s,id).find(x=>x!==v&&(action==='dry'?x.wet>0:x.dirt>0))
  if(which&&which!==v){
   if(action==='dry')which.wet=decrease(which.wet,55)
   else which.dirt=decrease(which.dirt,45)
   touch(s,which)
  }else if(p.cleanliness)p.cleanliness=decrease(p.cleanliness,30)
  else return 'NO_NEED'
  if(action==='dry'||action==='wipeTool'||d.number===3||d.number===4)wear(s,v,3)
  else useUnit(s,v)
  return ''
 }
 switch(d.action){
  case 'wash':case 'dry':case 'wipeTool':return wash(d.action)
  case 'diagnose':
   if(d.tag!=='clinic')return
   p.notes=[...(p.notes??[]),'Пульс · силы '+Math.round(p.energy)+' · жизнеспособность '+Math.ceil(p.hp)+' · жар '+Math.round(p.fever??0)].slice(-25)
   wear(s,v,.25);return ''
  case 'compress':case 'dress':case 'wipe':case 'patch':
   if(!target.loss)return 'NO_NEED'
   if(['patch','wipe'].includes(d.action)&&target.loss>.03)return 'Нужен бинт'
   if(target.loss>.18&&!['med_14','med_12','med_07'].includes(d.id))return 'Нужен перевязочный набор'
   helped()
   target.loss=0;target.remaining=0;target.bandaged=true
   if(talent(p,'medicine',2))p.cleanliness=Math.max(0,(p.cleanliness??0)-5)
   break
  case 'pain':
   if(!target.pain)return 'NO_NEED'
   for(const zone of p.body)zone.pain=decrease(zone.pain,talent(p,'medicine',4)?35:25)
   break
  case 'coolWound':case 'burn':case 'clean':case 'cleanTool':
   if(!target.trauma&&!target.pain)return 'NO_NEED'
   helped();target.pain=decrease(target.pain,talent(p,'medicine',6)?18:12)
   target.trauma=decrease(target.trauma,3)
   if(d.action==='cleanTool'){wear(s,v,2);return ''}
   break
  case 'splint':
   if(!p.body.slice(6).some(b=>b.trauma>0))return 'NO_NEED'
   p.support=w.t+(talent(p,'medicine',4,1)?30:24)*tickHour;break
  case 'fever':
   if(!p.fever)return 'NO_NEED'
   p.fever=decrease(p.fever,talent(p,'medicine',8)?42:30);break
  case 'rehydrate':
   if(p.water>=100)return 'NO_NEED'
   p.water=increase(p.water,talent(p,'medicine',8,1)?18:14);break
  case 'stabilize':{
   const patient=Object.values(w.players).filter(a=>a.online&&a.level===p.level&&Math.hypot(a.x-p.x,a.y-p.y)<=1.4)
    .sort((a,b)=>a.hp-b.hp)[0]
   if(!patient||patient.hp>=100)return 'NO_NEED'
   practice(w,id,{skill:'medicine',op:'stabilize',object:patient.profile.call,source:'Стабилизация',kind:'expert'})
   patient.hp=increase(patient.hp,talent(p,'medicine',2,1)?27:20)
   for(const z of patient.body){z.loss=0;z.remaining=0;z.bandaged=true}
   break
  }
  default:return
 }
 useUnit(s,v)
 return ''
}
