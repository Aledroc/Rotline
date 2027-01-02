import {restSanitation} from './rest-sanitation.ts'
import {bedAt,bedComfort,bedWarmth} from '../inventory/bedding-shape.ts'
import {tentAt} from '../inventory/tent-shape.ts'
import {cabinWindowLeak} from '../worldgen/van-windows.ts'
import {stoveHeat} from '../inventory/stove.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {dropReloadHand} from '../inventory/long-reload.ts'
import {day,hour,level,trait,panicFactor,heatLoss,recoveryBoost} from '../characters/growth.ts'
import {identifyMob} from '../characters/defence.ts'
import {freshness} from '../inventory/climate.ts'
import {waterTypes} from '../inventory/catalog.ts'
import {ground,notify,owned,personal,refresh,updateCarry,type Hero} from '../inventory/actors.ts'
import {children,inside as contents,touch,pickupHands,move} from '../inventory/ledger.ts'
import {dist,inside,visible,type World} from '../sim.ts'
import {sceneOf,planAt,type Landmark} from '../worldgen/scene.ts'
import {wound} from './trauma.ts'
import {weapon} from '../reload.ts'
import {armPain,clamp,type Environment} from './model.ts'
import {weatherSampler} from './weather.ts'
import {waterReserveScope} from './water-reserve.ts'
import {thermalOutfit,thermalExposure,thermalColdRate,thermalItem,heatStressRate,heatWaterFactor,heatRecoveryFactor} from './thermal.ts'

const weatherCache=new WeakMap<World,ReturnType<typeof weatherSampler>>()
export function conditions(w:World):Environment{
 if(w.settlement.day)return w.settlement.day
 let sample=weatherCache.get(w)
 if(!sample){sample=weatherSampler();weatherCache.set(w,sample)}
 return sample(w.t,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart)
}
export function sheltered(w:World,p:Hero){
 const scene=sceneOf(w)
 return !!tentAt(w,p)||(scene?!!planAt(scene,p):w.sites.some((a,i)=>i!==1&&inside(p,a,w)))
}
export function besideFire(w:World,p:Hero,range=1.6){
 return w.store?.spots?.some(q=>q.kind==='fire'&&q.until>w.t&&dist(q,p)<=range&&visible(w,p,q,false))
}
export function warmth(w:World,p:Hero){
 return (p.heatUntil??0)>w.t||besideFire(w,p)||stoveHeat(w,p)||w.power&&w.charge>0&&w.store?.base.heat&&
 dist(p,w.sites[0])<2.8&&visible(w,p,w.sites[0],false)
}
export function panic(p:Hero,amount:number,t:number){
 p.panic=clamp((p.panic??0)+amount*panicFactor(p))
 p.vital.unsafeUntil=t+20
}
function danger(w:World,p:Hero){
 const b=p.vital
 if(w.t%4===0){
  for(const z of w.mobs){
   if(z.hp<=0||dist(z,p)>4||!visible(w,z,p))continue
   const uid=identifyMob(w,z)
   if(b.jumps[uid]===undefined||w.t-b.jumps[uid]>200)panic(p,8,w.t)
   b.jumps[uid]=w.t;b.unsafeUntil=w.t+20
  }
  if(w.t%200===0)for(const [k,t] of Object.entries(b.jumps))if(w.t-t>200)delete b.jumps[k]
 }
 if(b.unsafeUntil<=w.t&&p.panic)p.panic=clamp(p.panic-3/20)
}
export function sharedMeal(w:World,id:string){
 const p=w.players[id],today=Math.floor(w.t/day)
 // Legacy 'meal' could have represented a cold dish. The new positive
 // hot observation is saved independently; old daily rewards stay intact.
 p.vital.meal=w.t;p.vital.hotMeal=w.t
 const diners=Object.values(w.players).filter(q=>q.online&&q.hp>0&&typeof q.vital.hotMeal==='number'&&
  q.vital.hotMeal<=w.t&&Math.floor(q.vital.hotMeal/day)===today&&
  w.t-q.vital.hotMeal<=hour/4&&dist(q,p)<=3&&visible(w,p,q,false))
 if(diners.length<2)return
 for(const q of diners)if(q.vital.mealDay!==today){
  q.vital.mealDay=today
  q.morale=clamp((q.morale??60)+4)
  q.notice={text:'Горячая еда вместе · мораль +4',until:w.t+60}
 }
}
function clothing(w:World,id:string,weather:Environment,moving:boolean,running:boolean){
 const s=w.store,p=w.players[id],b=p.vital
 const shelter=sheltered(w,p),seated=inAnyVehicle(w,id),roof=shelter||seated,leak=!shelter&&seated?cabinWindowLeak(w,id):0
 const heat=warmth(w,p)
 const protection=thermalOutfit(p.clothing)
 const bedding=p.wake?bedAt(w,p):undefined
 if(bedding&&(roof||weather.rain<.35))protection.warmth+=bedWarmth(bedding.bedding)
 const wetRate=(rainProtection:number)=>heat?-25:roof?leak?(-8*(1-leak)+thermalExposure(weather.rain,rainProtection)*leak):-8:thermalExposure(weather.rain,rainProtection)
 b.wet=clamp(b.wet+wetRate(protection.rain)*20/hour)
 const wind=Math.hypot(weather.windX??0,weather.windY??0),covered=thermalColdRate(weather.tempC,b.wet,roof,wind,protection)
 const rate=leak?covered*(1-leak)+thermalColdRate(weather.tempC,b.wet,false,wind,protection)*leak:covered
 b.cold=clamp(b.cold+(heat?-18:rate<=0?rate:rate*heatLoss(p))*20/hour)
 const hot=heatStressRate(weather.tempC,roof,Math.hypot(weather.windX??0,weather.windY??0),weather.rain,protection,moving,running,!!heat)
 b.heat=clamp((b.heat??0)+hot*20/hour)
 if(!s||w.t%100!==0||p.packing||b.job)return
 const kit=personal(s,id,'body')
 if(!kit)return
 const changed=[]
 for(const v of children(s,kit)){
  if(!['wear','guard','carry','wash'].includes(v.definitionId.split('_')[0]))continue
  const wet=clamp(v.wet+wetRate(Math.max(0,protection.rain-(thermalItem(v.definitionId)?.rain??0)))*100/hour)
  if(wet!==v.wet){v.wet=wet;changed.push(v)}
 }
 if(changed.length){touch(s,...changed);refresh(w,id)}
}
export function canSprint(p:Hero,t:number){
 const b=p.vital
 if(p.alertness>=10){delete b.fastUntil;return true}
 if(!b.fastUntil||t>=b.fastUntil+80){
  if(p.energy<30)return false
  b.fastUntil=t+30
 }
 return t<=b.fastUntil
}
export {armPain}
export function grip(w:World,id:string){
 const p=w.players[id],s=w.store
 if(!s||armPain(p)<70)return
 if(s.roots['p/'+id+'/reloadhand']?.contents.length){
  dropReloadHand(w,id);delete p.longReload
  notify(w,id,'Травма руки · магазин остался на земле')
 }
 if(p.carry.hands<2)return
 for(const v of children(s,personal(s,id,'hands'))){
  if(pickupHands(v)<2)continue
  const floor=ground(s,p)
  if(v.id===p.gunId){
   for(const part of children(s,personal(s,id,'loaded'))){
    if(move(s,part,floor).code)throw Error('Не удалось положить боеприпасы')
   }
   Object.assign(p,weapon())
   delete p.gunId;delete p.magDef;delete p.roundDef
  }
  if(move(s,v,floor).code)throw Error('Не удалось положить груз')
  notify(w,id,'Травма руки · тяжёлый груз остался на земле')
  updateCarry(w)
 }
}
export function metabolism(w:World,id:string,moving:boolean,running:boolean,pedalling=false){
 const p=w.players[id],b=p.vital,t=w.t
 const withdrawal=trait(p,'coffee')&&t-p.book.coffeeAt>=day&&t-p.book.coffeeAt<day+hour*4
 const weather=conditions(w)
 if(t%20===0){
  clothing(w,id,weather,moving,running)
  if(besideFire(w,p,.33)){
   wound(w,id,10+w.t/20%2,6,'burn')
   p.wake=0;notify(w,id,'Ожог · отойдите от огня')
  }
  const sick=b.syndrome
  if(sick&&t>=sick.symptoms){
   const progress=(t-sick.symptoms)/(sick.end-sick.symptoms)
   p.fever=Math.max(p.fever??0,20+progress*65)
   const z=p.body[sick.zone]
   z.pain=clamp(z.pain+progress*.04)
  }
  if(p.heatUntil&&t>=p.heatUntil)delete p.heatUntil
 }
 danger(w,p)
 const quality=p.body.some(z=>z.kind==='burn'&&z.trauma&&!z.bandaged)?.6:1
 const crowded=restSanitation(w,p)
 const restingBed=p.wake?bedAt(w,p):undefined
 const comfort=(crowded?.75:1)*(restingBed?bedComfort(restingBed.bedding):p.wake&&tentAt(w,p)? .75:1)
 p.alertness=clamp(p.alertness+(p.wake?11*recoveryBoost(p)*quality*comfort:withdrawal?-5:-4)/hour)
 if(p.wake){
  b.restAt??=t
  if(t-b.restAt+1>=4*hour){b.saved=false;b.falls=0;b.selfUsed=false}
 }else delete b.restAt
 if(dist(p,w.sites[0])>=24)b.away=true
 if(b.away&&dist(p,w.sites[0])<2&&!moving&&visible(w,p,w.sites[0],false)){
  b.away=false;b.selfUsed=false
 }
 const working=pedalling||running||moving&&!!(p.bag.power_05||p.bag.auto_01||b.drag||p.carry.massG>p.carry.comfortG)
 const hot=b.heat??0
 const drain=3*(working?1.4:1)*(weather.tempC>=30?1.3:1)*heatWaterFactor(hot)
 // Measure actual metabolism calls, never elapsed offline world time. Old
 // saves retain completed samples; their unknown active partial is not
 // extrapolated into a fake hourly rate after a reconnect.
 if(b.waterSampleTicks===undefined){b.waterSampleTicks=0;b.waterCost=0}
 b.waterSampleTicks++;b.waterCost+=drain*25/hour
 if(b.waterSampleTicks>=hour){
  b.drain.push(Math.round(b.waterCost*10)/10)
  if(b.drain.length>6)b.drain.shift()
  b.lastSample=w.t;b.waterSampleTicks=0;b.waterCost=0
 }
 p.water=clamp(p.water-drain/hour)
 p.food=clamp(p.food-2/hour)
 p.rest=moving?0:Math.min(21,p.rest+1)
 const recovery=(moving?3:p.rest>20?level(p,'endurance')>=3?10.35:9:0)*(p.water<30?.7:1)*(withdrawal?.8:1)*heatRecoveryFactor(hot)
 const exertion=p.carry.massG>p.carry.comfortG?1.4:1
 const climb=p.track&&level(p,'endurance')>=7?.85:1
 p.energy=clamp(p.energy+(pedalling?-4.5*exertion*(1+(1-heatRecoveryFactor(hot))*.65):running?-11*exertion*climb*(1+(1-heatRecoveryFactor(hot))*.65):recovery)/20)
 if(p.energy<20)p.winded=true
 if(p.energy>=30)p.winded=false
 p.damage+=((p.water?0:4)+(p.food?0:2)+(b.cold>85?1:0))/hour
 if(p.damage>=1-1e-9){
  p.hp=Math.max(0,p.hp-1)
  p.damage=Math.max(0,p.damage-1)
  if(!p.hp)b.deathReason=!p.water?'Обезвоживание':!p.food?'Истощение':'Переохлаждение'
 }
}
/** Six active in-game hours, including the actually measured fraction of
 * the current hour; no offline time and no artificial per-frame projection.
 * Before any real sample, use the same idle base/heat modifiers as metabolism. */
function waterRate(p:Hero,tempC:number){
 const b=p.vital,recent=b.drain.slice(-6),ticks=b.waterSampleTicks??0,fraction=Math.min(1,Math.max(0,ticks/hour))
 let sum=recent.reduce((a,n)=>a+n,0),weight=recent.length
 if(fraction>0){sum+=b.waterCost;weight+=fraction;if(recent.length===6){sum-=recent[0]*fraction;weight-=fraction}}
 return weight>0?sum/weight:75*(tempC>=30?1.3:1)*heatWaterFactor(b.heat??0)
}
export function waterSupply(w:World,selection?:{home:Landmark,owner:string}){
 const s=w.store!,scope=waterReserveScope(w,selection?.home),counted=new Set<string>(),temp=conditions(w).tempC
 let storedMl=0,carriedMl=0,rate=0,party=0
 const potable=(v:ReturnType<typeof contents>[number])=>{
  if(counted.has(v.id)||!v.fluid||!waterTypes.includes(v.fluid.type)||v.fluid.quality<80||freshness(v)==='spoiled')return 0
  counted.add(v.id);return v.fluid.ml
 }
 // Same existing one scoped ledger-root pass only when base health view is
 // requested; actual plan/floor coarse checks precede any geometry query.
 for(const r of Object.values(s.roots))if(scope.stored(r))for(const v of contents(s,r))storedMl+=potable(v)
 for(const [id,p] of Object.entries(w.players))if(p.online&&!p.vital.deceased&&(!selection||selection.owner===id)){
  party++;rate+=waterRate(p,temp)
  if(scope.at(p))for(const v of owned(s,id))carriedMl+=potable(v)
 }
 const baseMl=selection?0:s.base.water,ml=baseMl+storedMl+carriedMl
 return {ml,party,perHour:Math.round(rate*10)/10,hours:rate>0?Math.floor(ml/rate):0,storedMl,carriedMl,baseMl,scope:scope.scope}
}
