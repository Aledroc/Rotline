import type {World} from '../sim.ts'
import type {Ledger,Request,Root,Thing} from './model.ts'
import {market,marketPreview,marketStock} from './market.ts'
import {basketLimit,quoteBasket,type BasketValuation} from './market-price.ts'
import {bin,inside,item,move,personalRoots} from './ledger.ts'
import {limit,refresh,reservedWeapon,stow} from './actors.ts'
import {definition} from './catalog.ts'
import {practice} from '../characters/growth.ts'

type BasketRow={v:Thing,count:number}
type BasketPlan={market:Root,buy:boolean,value:number,rows:BasketRow[]}
type BasketReady={code:string,plan?:BasketPlan}
/** Validation is cheap and revisioned; no shadow ledger is allocated during
 * private view or continuously while the user is composing a basket. */
export function prepareBasket(w:World,id:string,c:Request,allowed:Set<string>):BasketReady{
 const s=w.store!,p=w.players[id],counter=s.roots[market],m=s.market
 if(!m||!counter||!allowed.has(market)||c.from.id!==market||p.level||Math.hypot(w.sites[2].x-p.x,w.sites[2].y-p.y)>1.4)return {code:'NO_ACCESS'}
 if(counter.rev!==c.from.rev)return {code:'STALE_CONTAINER'}
 if(!c.basket?.length||c.basket.length>basketLimit)return {code:'BAD_COMMAND'}
 const stock=marketStock(s),rows:BasketRow[]=[],values:BasketValuation[]=[],seen=new Set<string>()
 for(const row of c.basket){
  if(seen.has(row.itemId))return {code:'BAD_COMMAND'};seen.add(row.itemId)
  if(!allowed.has(row.itemId)||!allowed.has(row.from.id))return {code:'NO_ACCESS'}
  const v=item(s,row.itemId),parent=bin(s,row.from.id)
  if(!v||!parent||v.parent!==parent.id||v.rev!==row.itemRev||parent.rev!==row.from.rev)return {code:'STALE_CONTAINER'}
  if(!Number.isSafeInteger(row.count)||row.count<=0||row.count>v.count)return {code:'BAD_COUNT'}
  const basis=marketPreview(s,id,v,stock)
  if(!basis||basis.blocked)return {code:basis?.blocked??'NO_ACCESS'}
  if(reservedWeapon(w,id,v))return {code:'BUSY'}
  rows.push({v,count:row.count});values.push({definitionId:v.definitionId,basis,count:row.count})
 }
 const total=quoteBasket(values)
 if(!total)return {code:'BAD_COMMAND'}
 if(total.value!==Number(c.option))return {code:'STALE_CONTAINER'}
 if(total.value<=0||total.value>(total.buy?p.marketCredit??0:m.cash))return {code:'INSUFFICIENT'}
 // Stable physically constrained-first placement for purchases; a given
 // basket's placement must not depend on the order of its UI clicks.
 rows.sort((a,b)=>{if(total.buy){const d=definition(a.v.definitionId),e=definition(b.v.definitionId),n=e.lengthMm-d.lengthMm||e.volumeMl*b.count-d.volumeMl*a.count;if(n)return n}return a.v.id.localeCompare(b.v.id,'en')})
 return {code:'',plan:{market:counter,rows,buy:total.buy,value:total.value}}
}
/** All actual market + own storage descendants are readable, but only the
 * player's own graph, the market root and selected market items are cloned.
 * Untouched market leaves are read-only references: move() touches only its
 * source/destination paths. Never clone the city/world or another player's
 * inventory. Existing move/stow/refresh checks aggregate load and hands. */
export function finishBasket(w:World,id:string,plan:BasketPlan){
 const s=w.store!,p=w.players[id],m=s.market!,baseRev=s.rev,baseSerial=s.serial,selected=new Set(plan.rows.map(r=>r.v.id))
 // refresh() may turn off the player's actual invalid active torch. Clone
 // that exact reference too rather than ever allowing a shared market leaf
 // to be changed even in a corrupted older actor-state edge case.
 if(p.torchId)selected.add(p.torchId)
 const roots:Ledger['roots']={},items:Ledger['items']={}
 for(const r of personalRoots(s,id)){
  roots[r.id]=structuredClone(r)
  for(const v of inside(s,r))items[v.id]=structuredClone(v)
 }
 roots[plan.market.id]=structuredClone(plan.market)
 for(const v of inside(s,plan.market))items[v.id]=selected.has(v.id)?structuredClone(v):v
 const originalIds=new Set(Object.keys(items))
 const shadow:Ledger={...s,roots,items},actor=structuredClone(p),sim:World={...w,store:shadow,players:{...w.players,[id]:actor}}
 for(const row of plan.rows){
  const v=item(shadow,row.v.id);if(!v)return {code:'STALE_CONTAINER'}
  const r=plan.buy?stow(shadow,id,v,row.count,limit(actor),false,actor):move(shadow,v,roots[market],row.count)
  if(r.code)return {code:r.code}
  // Reuse actual carry calculation on the private shadow actor, so the next
  // line sees the existing physical seated/equipped hands and aggregate load.
  refresh(sim,id)
 }
 // Synchronous commit: no await, every failure until here affected only
 // shadow objects. Preserve all existing live object identities and update
 // only exact changed ancestors/items plus freshly allocated physical IDs.
 if(s.rev!==baseRev||s.serial!==baseSerial)return {code:'STALE_CONTAINER'}
 for(const key of Object.keys(items))if(!originalIds.has(key)&&bin(s,key))return {code:'STALE_CONTAINER'}
 for(const [key,r] of Object.entries(roots)){const old=s.roots[key];if(old.rev!==r.rev)Object.assign(old,r)}
 for(const [key,v] of Object.entries(items)){
  const old=item(s,key)
  if(!old)s.items[key]=v
  else if(old!==v&&old.rev!==v.rev)Object.assign(old,v)
 }
 s.rev=shadow.rev;s.serial=shadow.serial
 p.marketCredit=(p.marketCredit??0)+(plan.buy?-plan.value:plan.value);m.cash+=plan.buy?plan.value:-plan.value;m.trades++
 practice(w,id,{skill:'trade',op:'caravan',object:String(m.arrival),source:plan.buy?'Покупка у каравана':'Поставка каравану'})
 return {code:'',message:(plan.buy?'Куплено':'Продано')+' · позиций: '+plan.rows.length+' · '+plan.value+' очк.'}
}
