import {releaseConvoyMarket} from '../community/convoy.ts'
import {marketKey,marketHold,actorMarketHold,removeMarketHold,protectedMarketThing,marketHoldLimit,marketLotLimit} from './market-hold-state.ts'
import {practice,level} from '../characters/growth.ts'
import {definition,tickHour} from './catalog.ts'
import {addRoot,children,issue,move,rootOf,touch} from './ledger.ts'
import {limit,stow} from './actors.ts'
import type {World} from '../sim.ts'
import type {Ledger,Thing,Request} from './model.ts'
import {clamp,stream} from '../worldgen/spatial.ts'
import {freshness} from './climate.ts'
import {quoteAmount,type QuoteBasis,type MarketQuote} from './market-price.ts'
export {cost,type Valuation} from './market-price.ts'

export const market=marketKey
const lots=['drink_01','pantry_07','med_01','power_01','wash_01','camp_06','kitchen_01','melee_01',
 'carry_02','snack_01','tools_02','build_06','salvage_12','utility_07','farm_07','power_13','garage_06',
 'ammo_01','power_03','clinic_07','carry_03','kitchen_03','tools_01','paper_02']
/** A day's incoming shipment is finite and shared. A reconnect cannot trigger a new one. */
export function caravan(w:World){
 const s=w.store!,day=Math.floor(w.t/(tickHour*24))
 if(s.market&&s.market.arrival>=day)return
 const b=s.roots[market]??addRoot(s,market,'market','Обмен у мастерской')
 const supplier:NonNullable<Ledger['market']>=s.market??={arrival:-1,cash:0,trades:0,relation:0}
 // Expire holds only when the actual next shipment arrives, not on reconnect.
 delete supplier.holds
 const rand=stream(s.seed,'caravan',String(day))
 for(let i=0;i<12&&b.contents.length<60;i++){
  const d=lots[i<6?i:6+Math.floor(rand()*(lots.length-6))]
  const v=issue(s,b,d,Math.min(definition(d).stack,1+Math.floor(rand()*5)),w.t)
  if(i>=6)v.durability=65+Math.floor(rand()*36)
  v.source='shipment/'+day
 }
 supplier.cash=Math.min(400,supplier.cash+160)
 supplier.arrival=day
 releaseConvoyMarket(w,b,day)
 touch(s,b)
}
/** One current market inventory scan for all private item previews. */
export function marketStock(s:Ledger){
 const stock=new Map<string,number>()
 for(const v of children(s,s.roots[market]))stock.set(v.definitionId,(stock.get(v.definitionId)??0)+v.count)
 return stock
}
function quoteBasis(s:Ledger,v:Thing,stock:ReadonlyMap<string,number>):QuoteBasis{
 const buy=rootOf(s,v).kind==='market'
 const condition=freshness(v)==='spoiled'?.25:v.durability/100*(1-v.dirt/200)*(1-v.wet/400)
 const relation=clamp(1-(s.market?.relation??0)/400,.85,1.25)
 return {baseValue:definition(v.definitionId).value,stock:stock.get(v.definitionId)??0,condition,relation,buy}
}
export function quote(s:Ledger,v:Thing,count=1){
 const basis=quoteBasis(s,v,marketStock(s))
 return {value:quoteAmount(basis,count),buy:basis.buy}
}
function tradeBlocked(s:Ledger,id:string,v:Thing){
 const held=marketHold(s,v)
 if(held&&held.actor!==id)return 'MARKET_HELD'
 return protectedMarketThing(v)||v.parent!==market&&rootOf(s,v).owner!==id?'RESERVED':''
}
/** Only scoped, physically reachable market/owned things are offered. The
 * private quote carries the original coefficients, not rounded price tiers. */
type MarketVisitor={life:number,credit:number}
/** No depositor, holder or hidden stock identity leaves the existing
 * private market view: a peer gets only the standard blocked reason. */
function reserveReason(s:Ledger,id:string,v:Thing,basis:QuoteBasis,actor:MarketVisitor){
 if(!s.market||v.parent!==market||protectedMarketThing(v))return 'RESERVED'
 if(v.count>marketLotLimit)return 'MARKET_LOT_LIMIT'
 if(actorMarketHold(s,id))return 'MARKET_ONE_HOLD'
 if(Object.keys(s.market.holds??{}).length>=marketHoldLimit)return 'MARKET_HOLD_LIMIT'
 const value=quoteAmount(basis,v.count)
 return !value||value>actor.credit?'INSUFFICIENT':''
}
export function marketPreview(s:Ledger,id:string,v:Thing,stock:ReadonlyMap<string,number>,expert?:MarketVisitor):MarketQuote|undefined{
 if(v.parent!==market&&rootOf(s,v).owner!==id)return
 const basis=quoteBasis(s,v,stock),blocked=tradeBlocked(s,id,v),held=marketHold(s,v)
 const own=!!held&&held.actor===id&&(!expert||expert.life===held.life)
 const why=expert&&v.parent===market&&!held&&!blocked?reserveReason(s,id,v,basis,expert):undefined
 return {...basis,value:quoteAmount(basis,1),...(blocked?{blocked}:{}),...(own?{holdUntil:held!.until}:why!==undefined?why?{reserveReason:why}:{reserveUntil:s.market!.arrival+1}:{})}
}
export function marketHoldCheck(w:World,id:string,c:Request,allowed:Set<string>){
 const s=w.store!,p=w.players[id],b=s.roots[market],m=s.market
 if(!p||!p.online||p.hp<=0||p.vital.deceased||level(p,'trade')<7)return 'MARKET_EXPERT'
 if(!b||!m||p.level||c.from.id!==market||!allowed.has(market)||!c.itemId||!allowed.has(c.itemId))return 'NO_ACCESS'
 const v=s.items[c.itemId]
 if(!v||v.parent!==market||v.rev!==c.itemRev||b.rev!==c.from.rev)return 'STALE_CONTAINER'
 const hold=marketHold(s,v)
 if(c.option==='cancel')return hold?.actor===id&&hold.life===p.vital.life?'':'NO_ACCESS'
 if(c.option!=='reserve')return 'BAD_COMMAND'
 return tradeBlocked(s,id,v)||(hold?'MARKET_ONE_HOLD':reserveReason(s,id,v,quoteBasis(s,v,marketStock(s)),{life:p.vital.life,credit:p.marketCredit??0}))
}
export function finishMarketHold(w:World,id:string,c:Request,allowed:Set<string>){
 const code=marketHoldCheck(w,id,c,allowed);if(code)return {code}
 const s=w.store!,m=s.market!,v=s.items[c.itemId!],p=w.players[id]
 if(c.option==='cancel')removeMarketHold(s,v.id)
 else (m.holds??={})[v.id]={actor:id,life:p.vital.life,until:m.arrival+1}
 touch(s,s.roots[market])
 return {code:'',message:c.option==='cancel'?'Бронь лота снята':'Лот забронирован до следующего рейса'}
}
export function exchange(w:World,id:string,v:Thing,proposed:number,count=1){
 const s=w.store!,b=s.roots[market],p=w.players[id],m=s.market
 if(!m||!b||Math.hypot(w.sites[2].x-p.x,w.sites[2].y-p.y)>1.4||p.level)return 'NO_ACCESS'
 const blocked=tradeBlocked(s,id,v)
 if(blocked)return blocked
 if(!Number.isSafeInteger(count)||count<=0||count>v.count)return 'BAD_COUNT'
 const {buy,value}=quote(s,v,count)
 if(value!==proposed)return 'STALE_CONTAINER'
 if(!value||value>(buy?p.marketCredit??0:m.cash))return 'INSUFFICIENT'
 const r=buy?stow(s,id,v,count,limit(p),false,p):move(s,v,b,count)
 if(r.code)return r.code
 if(buy&&v.parent!==market)removeMarketHold(s,v.id)
 p.marketCredit=(p.marketCredit??0)+(buy?-value:value)
 m.cash+=buy?value:-value
 m.trades++
 practice(w,id,{skill:'trade',op:'caravan',object:String(m.arrival),source:buy?'Покупка у каравана':'Поставка каравану'})
 return ''
}
