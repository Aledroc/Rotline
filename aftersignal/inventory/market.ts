import {practice} from '../characters/growth.ts'
import {definition,tickHour} from './catalog.ts'
import {addRoot,children,issue,move,rootOf,touch} from './ledger.ts'
import {limit,stow} from './actors.ts'
import type {World} from '../sim.ts'
import type {Ledger,Thing} from './model.ts'
import {clamp,stream} from '../worldgen/spatial.ts'
import {freshness} from './climate.ts'

export const market='market/workshop'
const lots=['drink_01','pantry_07','med_01','power_01','wash_01','camp_06','kitchen_01','melee_01',
 'carry_02','snack_01','tools_02','build_06','salvage_12','utility_07','farm_07','power_13','garage_06',
 'ammo_01','power_03','clinic_07','carry_03','kitchen_03','tools_01','paper_02']
/** A day's incoming shipment is finite and shared. A reconnect cannot trigger a new one. */
export function caravan(w:World){
 const s=w.store!,day=Math.floor(w.t/(tickHour*24))
 if(s.market&&s.market.arrival>=day)return
 const b=s.roots[market]??addRoot(s,market,'market','Обмен у мастерской')
 const supplier=s.market??={arrival:-1,cash:0,trades:0,relation:0}
 const rand=stream(s.seed,'caravan',String(day))
 for(let i=0;i<12&&b.contents.length<60;i++){
  const d=lots[i<6?i:6+Math.floor(rand()*(lots.length-6))]
  const v=issue(s,b,d,Math.min(definition(d).stack,1+Math.floor(rand()*5)),w.t)
  if(i>=6)v.durability=65+Math.floor(rand()*36)
  v.source='shipment/'+day
 }
 supplier.cash=Math.min(400,supplier.cash+160)
 supplier.arrival=day
 touch(s,b)
}
export type Valuation={value:number,scarcity:number,condition:number,relation:number,count:number}
export function cost(list:Valuation[],buyback=false){
 const total=list.reduce((n,x)=>n+x.value*x.count*clamp(x.scarcity,.7,2)*clamp(x.condition,.25,1)*clamp(x.relation,.85,1.25),0)
 return buyback?Math.floor(total*.65):Math.round(total)
}
export function quote(s:Ledger,v:Thing,count=1){
 const buy=rootOf(s,v).kind==='market'
 const stock=children(s,s.roots[market]).filter(k=>k.definitionId===v.definitionId).reduce((a,c)=>a+c.count,0)
 const scarcity=clamp(1.45-.12*(stock+(buy?0:count)),.7,2)
 const condition=freshness(v)==='spoiled'?.25:v.durability/100*(1-v.dirt/200)*(1-v.wet/400)
 const value=definition(v.definitionId).value
 const relation=clamp(1-(s.market?.relation??0)/400,.85,1.25)
 return {value:cost([{value,condition,scarcity,relation,count}],!buy),buy}
}
export function exchange(w:World,id:string,v:Thing,proposed:number,count=1){
 const s=w.store!,b=s.roots[market],p=w.players[id],m=s.market
 if(!m||!b||Math.hypot(w.sites[2].x-p.x,w.sites[2].y-p.y)>1.4||p.level)return 'NO_ACCESS'
 if(v.contents.length||v.bound||v.keyOwner||v.parent!==market&&rootOf(s,v).owner!==id||
  ['clinic_12','clinic_05','clinic_06','power_05','signal_01','ranged_01'].includes(v.definitionId))return 'RESERVED'
 if(!Number.isSafeInteger(count)||count<=0||count>v.count)return 'BAD_COUNT'
 const {buy,value}=quote(s,v,count)
 if(value!==proposed)return 'STALE_CONTAINER'
 if(!value||value>(buy?p.marketCredit??0:m.cash))return 'INSUFFICIENT'
 const r=buy?stow(s,id,v,count,limit(p),false,p):move(s,v,b,count)
 if(r.code)return r.code
 p.marketCredit=(p.marketCredit??0)+(buy?-value:value)
 m.cash+=buy?value:-value
 m.trades++
 practice(w,id,{skill:'trade',op:'caravan',object:String(m.arrival),source:buy?'Покупка у каравана':'Поставка каравану'})
 return ''
}
