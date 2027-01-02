import type {World} from '../sim.ts'
import type {Hero} from '../inventory/actors.ts'
import {onFoot,personal,wear} from '../inventory/actors.ts'
import {children} from '../inventory/ledger.ts'
import {definition} from '../inventory/catalog.ts'
import {stream} from '../worldgen/spatial.ts'
import {day,hour} from '../characters/growth.ts'
import {clamp,injuries,type Zone,type Injury} from './model.ts'

const limits=(x:number)=>Math.min(1,Math.max(0,x))
export type Layer={protection:number,durability:number}
export function localHit(base:number,layers:Layer[],penetration:number){
 const exposed=layers.reduce((v,l)=>v*(1-limits(l.protection)*limits(l.durability)*(1-limits(penetration))),1)
 return Math.max(0,base)*Math.max(.2,exposed)
}
const covered:Record<string,number[]>={
 head:[0],face:[0],eyes:[0],neck:[0],shirt:[1,4,5],vest:[1],coat:[1,2,3,4,5],mid:[1,2,3,4,5],
 base:[1,2,3,4,5,6,7,8,9],pants:[6,7,8,9],gloves:[2,3],arms:[2,3],knees:[6,7],feet:[10,11],socks:[10,11]
}
export function protection(w:World,id:string,index:number){
 const s=w.store,b=s&&personal(s,id,'body')
 if(!s||!b)return []
 return children(s,b).filter(v=>v.durability>0&&definition(v.definitionId).armor&&
   (v.definitionId==='wear_13'?[8,9]:v.definitionId==='wear_10'?[1,2,3,4,5,6,7,8,9]:covered[v.slot])?.includes(index))
  .map(v=>({item:v,protection:definition(v.definitionId).armor,durability:v.durability/100}))
}
export function functionOf(z:Zone){
 z.function=clamp(100-z.trauma)
 return z.function
}
const flow:Record<Injury,number>={cut:.18,graze:.03,burn:0,bite:.18,scratch:.03,deep:.5,bruise:0}
function apply(p:Hero,index:number,local:number,kind:Injury){
 const z=p.body[index]
 if(!z||!local)return
 p.hp=Math.max(0,p.hp-local*(index===0?1.5:index===1?1:.7))
 z.trauma=clamp(z.trauma+local)
 z.pain=clamp(Math.max(z.trauma,z.pain+local))
 z.episode=(z.episode??0)+1;z.treated=false
 const loss=flow[kind]
 if(loss>=z.loss){
  z.kind=kind;z.wound=injuries[kind];z.loss=loss
  z.remaining=loss===.03?800:0
  z.bandaged=false
  delete z.expiry;delete z.dressed;delete z.reopen;delete z.bandageWet
 }
 functionOf(z)
}
/** Compatibility for archived attack and test inputs. Live wounds also use place, clothing and a one-time event below. */
export function injure(p:Hero,index:number,base:number,cut:boolean,layers:Layer[]=[],penetration=0){
 apply(p,index,localHit(base,layers,penetration),cut?'cut':'graze')
}
export function wound(w:World,id:string,index:number,base:number,kind:Injury,penetration=0){
 const p=w.players[id],z=p.body[index]
 if(!z||p.hp<=0||!Number.isFinite(base)||base<=0)return 0
 const layers=protection(w,id,index),local=localHit(base,layers,penetration)
 const b=p.vital
 apply(p,index,local,kind)
 b.lastHit=w.t
 for(const layer of layers)wear(w.store!,layer.item,Math.max(.25,base*.18*layer.protection))
 const random=stream(w.store?.seed??w.region,'injury',id+'/'+b.life+'/'+index,z.episode)
 const duration=index>=6?2+random()*3:.5+random()*1.5
 z.recovery=Math.max(z.recovery??0,z.trauma/(duration*day))
 z.healedAt=w.t+Math.round(duration*day)
 if(kind==='bite'||kind==='scratch'){
  const strict=w.rules.spread==='strict'
  const chance=w.rules.spread==='none'?0:kind==='bite'?strict?1:.35:strict?0:.02
  const roll=random(),affected=roll<chance
  b.exposures.push({at:w.t,zone:index,episode:z.episode,kind,chance,roll,affected})
  if(b.exposures.length>20)b.exposures.shift()
  if(affected&&!b.syndrome)b.syndrome={at:w.t,symptoms:w.t+4*hour,end:w.t+day+(strict?Math.floor(random()*day):0),strict,zone:index}
 }
 if(kind!=='bruise'&&!z.complication){
  const dirt=(p.cleanliness??0)+layers.reduce((n,l)=>n+l.item.dirt*.2,0)
  if(random()<Math.min(.85,.06+dirt*.006+(kind==='deep'?.15:0))){
   z.contaminated=w.t+Math.floor((6+random()*12)*hour)
  }
 }
 if(!p.hp)b.deathReason=injuries[kind]
 w.settlement.changes++
 return local
}
export function bleeding(p:Hero,i:number){
 return (p.body[i]?.loss??0)*(p.vital.pressure===i?.3:1)
}
export function lossRate(p:Hero){return p.body.reduce((n,_,i)=>n+bleeding(p,i),0)}
export function dress(z:Zone,now:number,extra=1){
 const loss=z.loss
 z.loss=0;z.remaining=0;z.bandaged=true
 z.dressed=now;z.bandageWet=0;z.expiry=now+Math.round(8*hour*extra)
 if(loss>=.18)z.reopen=loss
}
export function clean(z:Zone,now:number){
 delete z.contaminated
 z.cleanUntil=now+12*hour
}
export function bleed(w:World,id:string){
 const p=w.players[id],b=p.vital
 let sum=0
 for(const [i,z] of p.body.entries()){
  if(z.remaining&&!--z.remaining){
   sum+=bleeding(p,i)
   z.loss=0
   continue
  }
  if(z.loss)sum+=bleeding(p,i)
  if(z.bandaged&&z.expiry){
   if(b.wet>60){
    z.bandageWet=clamp((z.bandageWet??0)+10/hour)
    z.expiry--
   }
   if(w.t>=z.expiry){
    z.bandaged=false
    if(z.reopen&&z.trauma>0&&w.t-(z.dressed??w.t)<6*hour)z.loss=z.reopen
    delete z.expiry;delete z.reopen
   }
  }
  if(w.t%20!==0)continue
  if(z.contaminated&&w.t>=z.contaminated){
   z.complication=1;delete z.contaminated
  }
  const elapsed=20/hour
  if(z.complication){
   const cleaned=(z.cleanUntil??0)>w.t
   z.complication=clamp(z.complication+elapsed*(cleaned?p.wake?-15:-6:3))
   z.pain=clamp(z.pain+elapsed*(cleaned?-1:2))
   if(!z.complication)delete z.complication
  }
  if(z.kind==='burn'&&w.t%750===0&&z.trauma&&!z.bandaged)z.pain=clamp(z.pain+4)
  if(z.trauma&&!z.loss&&!z.complication&&z.recovery){
   z.trauma=clamp(z.trauma-z.recovery*20)
   if(w.t>=(z.healedAt??Infinity))z.trauma=0
   z.pain=clamp(z.pain-z.recovery*25)
   functionOf(z)
   if(!z.trauma){z.wound='';z.pain=0;delete z.kind;delete z.recovery;delete z.healedAt}
  }
 }
 if(!sum)return
 if(w.t%20===0&&sum>=.18){
  const marks=w.settlement.blood
  marks.unshift({...onFoot(p),at:w.t})
  if(marks.length>120)marks.pop()
 }
 const loss=sum/20
 p.hp=Math.max(0,p.hp-loss)
 // Do not mistake continuing blood loss for a second hit while treating it.
 if(p.push)p.push.hp-=loss
 if(p.packing)p.packing.hp-=loss
 if(p.job)p.job.damage-=loss
 if(b.job)b.job.hp-=loss
 // Existing gradual blood loss is not a new impact during the 8-tick restraint action.
 if(p.vehicleBeltWork)p.vehicleBeltWork.hp-=loss
 if(!p.hp)b.deathReason='Кровопотеря'
}
