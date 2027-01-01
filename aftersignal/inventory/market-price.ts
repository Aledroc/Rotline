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
