import {clamp} from '../worldgen/spatial.ts'

export type Valuation={value:number,scarcity:number,condition:number,relation:number,count:number}
/** One unrounded total, then the existing whole-deal purchase/buyback rule. */
export function cost(list:Valuation[],buyback=false){
 const total=list.reduce((n,x)=>n+x.value*x.count*clamp(x.scarcity,.7,2)*clamp(x.condition,.25,1)*clamp(x.relation,.85,1.25),0)
 return buyback?Math.floor(total*.65):Math.round(total)
}
export type QuoteBasis={baseValue:number,stock:number,condition:number,relation:number,buy:boolean}
export type MarketQuote=QuoteBasis & {value:number,blocked?:string}
/** Shared server/client display calculation, not authority. A sale changes
 * incoming stock by the chosen count; never multiply a rounded unit quote. */
export function quoteAmount(basis:QuoteBasis,count:number){
 if(!Number.isSafeInteger(count)||count<=0)return 0
 const scarcity=clamp(1.45-.12*(basis.stock+(basis.buy?0:count)),.7,2)
 return cost([{value:basis.baseValue,condition:basis.condition,scarcity,relation:basis.relation,count}],!basis.buy)
}

export const basketLimit=12
export type BasketValuation={definitionId:string,basis:QuoteBasis,count:number}
/** One direction, one total and one rounding. Selling several actual stacks
 * of the same type uses their combined incoming quantity for scarcity. */
export function quoteBasket(lines:readonly BasketValuation[]){
 if(!lines.length||lines.length>basketLimit)return
 const buy=lines[0].basis.buy,incoming=new Map<string,number>(),groups=new Map<string,BasketValuation>()
 for(const row of lines){
  if(row.basis.buy!==buy||!Number.isSafeInteger(row.count)||row.count<=0)return
  if(!buy)incoming.set(row.definitionId,(incoming.get(row.definitionId)??0)+row.count)
  const b=row.basis,key=JSON.stringify([row.definitionId,b.baseValue,b.stock,b.condition,b.relation]),old=groups.get(key)
  if(old)old.count+=row.count;else groups.set(key,{...row})
 }
 // Identical raw valuation lines coalesce before multiplication; use stable
 // order for differing prices so stack splitting/reordering cannot create
 // floating-point rounding arbitrage.
 const values=[...groups].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,row])=>row).map(({definitionId,basis,count}):Valuation=>({value:basis.baseValue,count,condition:basis.condition,relation:basis.relation,
  scarcity:clamp(1.45-.12*(basis.stock+(buy?0:incoming.get(definitionId)!)),.7,2)}))
 return {buy,value:cost(values,!buy)}
}
