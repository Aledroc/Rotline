import {conditionResource,filterReason,filterRemaining} from './water-filter-state.ts'
import {clean,dress,functionOf} from '../survival/trauma.ts'
import {besideFire,sharedMeal} from '../survival/conditions.ts'
import {stoveHeat} from './stove.ts'
import {practice,talent} from '../characters/growth.ts'
import {definition,tickHour,waterTypes} from './catalog.ts'
import {bin,consume,move,touch,line,rootOf} from './ledger.ts'
import {carrying,grant,owned,wear,type Hero} from './actors.ts'
import {freshness} from './climate.ts'
import {hotMealReady} from './cooked-heat.ts'
import {change} from '../worldgen/scene.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {palette} from '../interiors/presets.ts'
import {visible,type World} from '../sim.ts'
import type {Ledger,Thing} from './model.ts'
import {bodyWash,itemWash,needsWashWater,reusableWash,washable,washItemMl} from './hygiene.ts'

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
 if(v.ration||!d.liquidMl||v.definitionId==='garage_07'||f&&f.type!=='drink_01')return 'INCOMPATIBLE'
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
 const hot=hotMealReady(v),before=v.count
 delete p.bonus
 useUnit(s,v)
 // The authoritative timed action has aged this actual item. Cold fresh
 // meals and a rejected/non-consuming action never count as a hot dinner.
 if(hot&&v.count<before)sharedMeal(w,id)
 if(d.tag==='cans')grant(w,id,'salvage_12')
 return ''
}
function portion(s:Ledger,v:Thing){
 if(v.count===1)return v
 const r=move(s,v,bin(s,v.parent)!,1)
 return s.items[r.id!]
}
export function cookingHeat(w:World,id:string){
 const p=w.players[id]
 return Math.hypot(w.sites[0].x-p.x,w.sites[0].y-p.y)<=1.4&&w.power&&w.charge>0||(p.heatUntil??0)>w.t||besideFire(w,p)||stoveHeat(w,p,true)
}
export function nourishment(w:World,id:string,v:Thing,other?:Thing):string|undefined{
 const s=w.store!,p=w.players[id],d=definition(v.definitionId)
 const warm=cookingHeat(w,id)
 if(v.ration){
  if(p.food>=100)return 'NO_NEED'
  p.food=increase(p.food,24)
  if(v.ration===2)v.ration=1;else delete v.ration
  touch(s,v)
  return ''
 }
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
  case 'filter':{
   // Network actions reserve exact target and wait the physical volume-rate
   // duration in commands.ts; the commit revalidates the same real IDs.
   const blocked=filterReason(v,other,!!(other&&rootOf(s,other).rain))
   if(blocked)return blocked
   const target=other!
   if(d.id==='camp_09'){
    if(rootOf(s,target).owner!==id)return 'NO_ACCESS'
    const ml=conditionResource(v.durability)
    if(!consume(s,v))return 'NO_STOCK'
    target.filterMl=ml;touch(s,target)
   }else{
    v.filterMl=filterRemaining(v)-target.fluid!.ml;target.fluid!.quality=100;touch(s,v,target)
   }
   return ''
  }
  case 'boil':{
   const vessel=other??owned(s,id).find(x=>x.fluid&&x.fluid.quality<80)
   if(!vessel?.fluid||!waterTypes.includes(vessel.fluid.type)||vessel.fluid.quality>=80)return 'Нужна ёмкость с технической водой'
   if(vessel.definitionId==='camp_15')return 'Перелейте техническую воду из бака в переносную тару для очистки'
   if(!warm)return 'Нужен очаг'
   vessel.fluid.quality=100;vessel.fluid.tempC=95;touch(s,vessel);wear(s,v,2)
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
export function care(w:World,id:string,v:Thing,other?:Thing,zone?:string,patient=id):string|undefined{
 const s=w.store!,actor=w.players[id],p=w.players[patient],d=definition(v.definitionId)
 if(!p||p.hp<=0||patient!==id&&(!p.online||Math.hypot(p.x-actor.x,p.y-actor.y)>1.4||!visible(w,actor,p,false)))return 'NO_ACCESS'
 const target=mostHurt(p,zone)
 const helped=()=>{
  if(target.treated||!target.trauma&&!target.loss)return
  target.treated=true
  practice(w,id,{skill:'medicine',op:'treat',object:patient+'/'+p.vital.life+'/'+p.body.indexOf(target)+'/'+(target.episode??0),
   source:d.name,kind:target.loss>=.18||target.trauma>=25?'expert':undefined})
 }
 const note=(text:string)=>{actor.notes=[...(actor.notes??[]),text].slice(-30)}
 const openStock=()=>owned(s,id).filter(x=>x!==v&&!line(s,x).some(parent=>'sealed' in parent&&parent.sealed))
 const wash=()=>{
  const which=other??openStock().find(x=>washable(x)&&x.dirt>0)
  if(which&&(!washable(which)||which===v))return 'Выберите загрязнённую вещь'
  const before=which?which.dirt:p.cleanliness??0
  if(before<=0)return 'NO_NEED'
  const amount=which?itemWash(d.id):bodyWash(d.id)
  if(!amount)return 'Выберите загрязнённую вещь'
  const ml=which&&needsWashWater(d.id)?washItemMl(which):!which&&d.id==='wash_01'?100:0
  let source=''
  if(ml){
   // Personal water is a real liquid in an accessible vessel. Prefer technical
   // water for equipment; body soap follows the existing Health UI rule.
   const water=openStock().filter(x=>x!==which&&x.fluid&&waterTypes.includes(x.fluid.type)&&x.fluid.ml>=ml&&(which||x.fluid.quality>=80)).sort((a,b)=>a.fluid!.quality-b.fluid!.quality)[0]
   if(water){if(!drain(s,water,ml))return 'NO_STOCK';source=definition(water.definitionId).name}
   else if(which){
    const sink=nearbyFixtures(w,actor).find(a=>palette[a.kind].action==='water'&&(w.geo!.changes[a.id]?.water??3000)>=ml)
    if(!sink)return 'Нужно '+ml+' мл игровой воды · тара или кран'
    change(w,sink.id,{water:(w.geo!.changes[sink.id]?.water??3000)-ml});source='Запас крана'
   }else return 'Нужно 100 мл чистой игровой воды'
  }
  const after=decrease(before,amount)
  if(which){which.dirt=after;touch(s,which)}else p.cleanliness=after
  if(reusableWash(d.id))wear(s,v,3);else useUnit(s,v)
  note((which?definition(which.definitionId).name:'Грязь героя')+' · '+Math.round(before)+' → '+Math.round(after)+(ml?' · '+source+' −'+ml+' мл':''))
  return ''
 }
 const dry=()=>{
  const which=other??openStock().find(x=>washable(x)&&x.wet>0)
  if(which&&(!washable(which)||which===v))return 'Выберите мокрую вещь'
  const before=which?which.wet:p.vital.wet
  if(before<=0)return 'NO_NEED'
  const after=decrease(before,which?55:30)
  if(which){which.wet=after;touch(s,which)}else p.vital.wet=after
  wear(s,v,3);note('Промокание · '+Math.round(before)+' → '+Math.round(after));return ''
 }
 const wipeTool=()=>{
  // Existing equipment maintenance unchanged; not part of the washing cycle.
  const which=other??owned(s,id).find(x=>x!==v&&x.dirt>0)
  if(which&&which!==v){if(which.dirt<=0)return 'NO_NEED';which.dirt=decrease(which.dirt,45);touch(s,which)}
  else return 'NO_NEED'
  wear(s,v,3);return ''
 }
 switch(d.action){
  case 'wash':return wash()
  case 'dry':return dry()
  case 'wipeTool':return wipeTool()
  case 'diagnose':
   if(d.tag!=='clinic')return
   p.notes=[...(p.notes??[]),'Пульс · силы '+Math.round(p.energy)+' · жизнеспособность '+Math.ceil(p.hp)+' · жар '+Math.round(p.fever??0)].slice(-25)
   wear(s,v,.25);return ''
  case 'compress':case 'dress':case 'wipe':case 'patch':
   if(!target.loss&&!(target.bandaged&&(target.bandageWet||target.complication||target.kind==='burn')))return 'NO_NEED'
   if(['patch','wipe'].includes(d.action)&&target.loss>.03)return 'Нужен бинт'
   if(target.loss>.18&&d.id!=='med_14')return 'Нужен перевязочный набор'
   helped()
   dress(target,w.t,talent(actor,'medicine',10)?1.5:1)
   if(p.vital.pressure===p.body.indexOf(target))delete p.vital.pressure
   if(['wipe','patch'].includes(d.action))clean(target,w.t)
   if(talent(actor,'medicine',2))p.cleanliness=Math.max(0,(p.cleanliness??0)-5)
   break
  case 'pain':
   if(!target.pain)return 'NO_NEED'
   for(const zone of p.body)zone.pain=decrease(zone.pain,talent(actor,'medicine',4)?35:25)
   break
  case 'coolWound':case 'burn':case 'clean':case 'cleanTool':
   if(!target.trauma&&!target.pain&&!target.complication&&!target.contaminated)return 'NO_NEED'
   helped();target.pain=decrease(target.pain,talent(actor,'medicine',6)?18:12)
   target.trauma=decrease(target.trauma,3)
   functionOf(target)
   if(d.action!=='coolWound')clean(target,w.t)
   if(d.action==='burn'&&target.kind==='burn')dress(target,w.t)
   if(d.action==='cleanTool'){wear(s,v,2);return ''}
   break
  case 'splint':
   if(!p.body.slice(6).some(b=>b.trauma>0))return 'NO_NEED'
   p.support=w.t+(talent(actor,'medicine',4,1)?30:24)*tickHour;break
  case 'fever':
   if(!p.fever)return 'NO_NEED'
   p.fever=decrease(p.fever,talent(actor,'medicine',8)?42:30);break
  case 'rehydrate':
   if(p.water>=100)return 'NO_NEED'
   p.water=increase(p.water,talent(actor,'medicine',8,1)?18:14);break
  case 'stabilize':{
   if(p.hp>=100)return 'NO_NEED'
   helped()
   p.hp=increase(p.hp,talent(actor,'medicine',2,1)?27:20)
   for(const z of p.body)if(z.loss)dress(z,w.t)
   delete p.vital.pressure
   break
  }
  default:return
 }
 useUnit(s,v)
 return ''
}
