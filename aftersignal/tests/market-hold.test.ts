import assert from 'node:assert/strict'
import test from 'node:test'
import {marketHoldFixture} from './market-hold-fixture.ts'
import {beginInventory,advanceInventory,stopInventory,byCommand,ref,validRequest} from '../inventory/commands.ts'
import {market,marketStock,marketPreview,quote,exchange,caravan} from '../inventory/market.ts'
import {marketHold,validMarketHolds,marketHoldLimit} from '../inventory/market-hold-state.ts'
import {view,reachables} from '../inventory/access.ts'
import {quoteDeal} from '../inventory/market-price.ts'
import {rootOf,bin,children,verify} from '../inventory/ledger.ts'
import {grant} from '../inventory/actors.ts'
import {decay} from '../inventory/climate.ts'
import {tickHour} from '../inventory/catalog.ts'
import {restore} from '../persistence.ts'
import {expire} from '../survival/lifecycle.ts'
import type {Request,Thing} from '../inventory/model.ts'
type Fixture=ReturnType<typeof marketHoldFixture>
let seq=0
function request(f:Fixture,v:Thing,type:Request['type'],option:string,fields:Partial<Request>={}):Request{
 return {v:1,type,commandId:'hold-'+(++seq),inputSeq:seq,from:ref(bin(f.s,v.parent)!),itemId:v.id,itemRev:v.rev,option,...fields}
}
const hold=(f:Fixture,v=f.stock,option='reserve')=>request(f,v,'MarketHold',option)
const trade=(f:Fixture,v:Thing,count=1)=>request(f,v,'Trade',String(quote(f.s,v,count).value),{count,to:ref(f.counter)})
function basket(f:Fixture,id:string,rows:[Thing,number][]):Request{
 const stock=marketStock(f.s),q=quoteDeal(rows.map(([v,count])=>({definitionId:v.definitionId,count,basis:marketPreview(f.s,id,v,stock)!})))!
 return {v:1,type:'TradeBasket',commandId:'hold-'+(++seq),inputSeq:seq,from:ref(f.counter),basket:rows.map(([v,count])=>({from:ref(bin(f.s,v.parent)!),itemId:v.id,itemRev:v.rev,count})),option:q.option}
}
function commit(f:Fixture,id:string,c:Request){
 const start=beginInventory(f.w,id,c);if(start)return start
 const job=f.w.players[id].packing;assert(job);f.w.t=job.until;advanceInventory(f.w,id,false)
 const receipt=byCommand(f.s,id,c.commandId);assert(receipt);return receipt
}
const physics=(f:Fixture)=>structuredClone({serial:f.s.serial,contents:f.counter.contents,items:Object.fromEntries(children(f.s,f.counter).map(v=>{const {aged,warm,tempC,cooled,fluid,...row}=v;if(!fluid)return [v.id,row];const {tempC:temperature,warm:thermal,...liquid}=fluid;return [v.id,{...row,fluid:liquid}]})),balances:f.ids.map(id=>f.w.players[id].marketCredit),cash:f.s.market!.cash,trades:f.s.market!.trades,stock:[...marketStock(f.s)]})
test('Actual existing market lot: level7 hold no debit, opaque peer denial in single/pure/mixed, ordinary same-good sale, current price, partial and full native IDs',()=>{
 const f=marketHoldFixture(),{w,s,counter,stock,expert,peer}=f,p=w.players[expert],q=w.players[peer],n=stock.count,oldPrice=quote(s,stock,n).value
 const supply=grant(w,peer,stock.definitionId);assert.equal(rootOf(s,supply).owner,peer)
 assert(!validRequest({...hold(f),count:1}));assert(!validRequest({...hold(f),itemRev:undefined}))
 assert.equal(commit(f,peer,hold(f)).code,'MARKET_EXPERT')
 p.marketCredit=oldPrice-1;assert.equal(commit(f,expert,hold(f)).code,'INSUFFICIENT');p.marketCredit=100
 const stale=trade(f,stock),prior=physics(f),request=hold(f),revision=counter.rev
 assert.equal(commit(f,expert,request).code,'OK');assert.deepEqual(physics(f),prior);assert(counter.rev>revision)
 const saved=marketHold(s,stock)!;assert.deepEqual(saved,{actor:expert,life:p.vital.life,until:s.market!.arrival+1})
 const own=view(w,expert).quotes![stock.id],other=view(w,peer).quotes![stock.id],beforeQuote=marketPreview(s,expert,stock,marketStock(s))!
 assert.equal(own.holdUntil,saved.until);assert.equal(other.blocked,'MARKET_HELD');assert(!Object.hasOwn(other,'holdUntil')&&!Object.hasOwn(other,'reserveUntil')&&!Object.hasOwn(other,'actor'))
 assert.equal(quote(s,stock,n).value,oldPrice);assert.equal(beforeQuote.value,other.value)
 const denied=physics(f)
 assert.equal(commit(f,peer,stale).code,'STALE_CONTAINER');assert.equal(commit(f,peer,trade(f,stock)).code,'MARKET_HELD')
 assert.equal(exchange(w,peer,stock,quote(s,stock).value),'MARKET_HELD');assert.equal(commit(f,peer,basket(f,peer,[[stock,1]])).code,'MARKET_HELD')
 assert.equal(commit(f,peer,basket(f,peer,[[stock,1],[supply,1]])).code,'MARKET_HELD')
 assert.deepEqual(physics(f),denied);assert.equal(commit(f,expert,request).code,'OK');assert.deepEqual(physics(f),denied)
 const alternative=children(s,counter).find(v=>v.id!==stock.id&&v.count<=5&&!view(w,expert).quotes![v.id].blocked)!;assert(alternative)
 assert.equal(commit(f,expert,hold(f,alternative)).code,'MARKET_ONE_HOLD')
 const sale=quote(s,supply).value;assert(sale>0);assert.equal(commit(f,peer,trade(f,supply)).code,'OK');assert.equal(q.marketCredit,100+sale);assert.equal(supply.parent,market)
 assert.equal(stock.count,n);assert.deepEqual(marketHold(s,stock),saved)
 const buy1=quote(s,stock).value,oldIds=new Set(Object.keys(s.items));assert.equal(commit(f,expert,trade(f,stock)).code,'OK');assert.equal(p.marketCredit,100-buy1)
 assert.equal(stock.count,n-1);assert.deepEqual(marketHold(s,stock),saved);assert.equal(view(w,peer).quotes![stock.id].blocked,'MARKET_HELD')
 const split=Object.values(s.items).find(v=>!oldIds.has(v.id)&&v.definitionId===stock.definitionId&&rootOf(s,v).owner===expert)!;assert(split&&split.count===1&&split.source===stock.source)
 const raw=JSON.parse(JSON.stringify(w)),r=restore(raw,w.region,f.scene);assert.deepEqual(r.store!.market?.holds,s.market!.holds);assert.equal(r.store!.items[stock.id].count,n-1);assert.equal(r.players[expert].marketCredit,100-buy1)
 const rem=quote(s,stock,stock.count).value;assert.equal(commit(f,expert,basket(f,expert,[[stock,stock.count]])).code,'OK');assert.equal(s.items[stock.id],stock);assert.equal(rootOf(s,stock).owner,expert);assert.equal(stock.count,n-1)
 assert(!s.market!.holds);assert.equal(p.marketCredit,100-buy1-rem);assert.equal(s.market!.trades,3);assert(verify(s))
 console.log('ROTLINE_ACTUAL_HOLD_TRADE '+JSON.stringify({stock:stock.id,count:n,split:split.id,full:stock.id,oldPrice,buy1,remainingPrice:rem,sale,credits:[p.marketCredit,q.marketCredit],cash:s.market!.cash,trades:s.market!.trades,peerOpaque:true,mixedDenied:true,partialLive:true,fullClear:true,restart:true}))
})
test('Actual timed cancel, one genuine next caravan, old shipment/price parity, death and strict restore',()=>{
 const f=marketHoldFixture(),{w,s,counter,stock,expert,peer}=f,p=w.players[expert],q=w.players[peer]
 const before=physics(f),job=hold(f);assert.equal(beginInventory(w,expert,job),undefined);assert.equal(stopInventory(w,expert)?.code,'INTERRUPTED');assert(!s.market!.holds);assert.deepEqual(physics(f),before)
 assert.equal(commit(f,expert,hold(f)).code,'OK');q.skills.trade.level=7;assert.equal(commit(f,peer,hold(f,stock,'cancel')).code,'NO_ACCESS')
 assert.equal(commit(f,expert,hold(f,stock,'cancel')).code,'OK');assert(!s.market!.holds);assert(!view(w,peer).quotes![stock.id].blocked)
 assert.equal(commit(f,expert,hold(f)).code,'OK')
 const snap=JSON.parse(JSON.stringify(w)),bad=structuredClone(snap);bad.store.market.holds[stock.id].life++;assert.throws(()=>restore(bad,w.region,f.scene),/Владелец брони/)
 const missing=structuredClone(snap);missing.store.market.holds[stock.id].until++;assert.throws(()=>restore(missing,w.region,f.scene),/бронь лота/)
 const baseline=structuredClone(w);delete baseline.store!.market!.holds
 const oldItems=counter.contents.slice(),day=s.market!.arrival+1;w.t=baseline.t=day*24*tickHour
 decay(w);decay(baseline);caravan(w);caravan(baseline)
 assert(!s.market!.holds&&!baseline.store!.market!.holds);assert.equal(s.market!.arrival,day);assert.deepEqual(s.market,baseline.store!.market)
 assert.deepEqual(counter.contents,baseline.store!.roots[market].contents);assert.deepEqual(children(s,counter),children(baseline.store!,baseline.store!.roots[market]))
 assert(oldItems.every(id=>counter.contents.includes(id)));const actualNew=counter.contents.filter(id=>!oldItems.includes(id));assert(actualNew.length>0&&actualNew.length<=12&&actualNew.every(id=>s.items[id].source==='shipment/'+day))
 const again=physics(f);caravan(w);assert.deepEqual(physics(f),again);assert.equal(view(w,peer).quotes![stock.id].blocked,undefined)
 assert.equal(commit(f,expert,hold(f)).code,'OK');const afterArrival=counter.contents.slice();expire(w,expert);assert(!s.market!.holds&&p.vital.deceased);assert.deepEqual(counter.contents,afterArrival);assert(!view(w,peer).quotes![stock.id].blocked);assert(verify(s))
 const fake=structuredClone(s),real=children(fake,fake.roots[market]).filter(v=>v.count<=5&&!v.contents.length&&!v.bound&&!v.keyOwner&&!['clinic_12','clinic_05','clinic_06','power_05','signal_01','ranged_01'].includes(v.definitionId))
 assert(real.length>marketHoldLimit);fake.market!.holds=Object.fromEntries(real.slice(0,marketHoldLimit).map((v,i)=>[v.id,{actor:'fixture-'+i,life:1,until:day+1}]));assert(validMarketHolds(fake));assert.equal(marketPreview(fake,peer,real[marketHoldLimit],marketStock(fake),{life:q.vital.life,credit:1000})?.reserveReason,'MARKET_HOLD_LIMIT');fake.market!.holds[real[marketHoldLimit].id]={actor:'fixture-over',life:1,until:day+1};assert.equal(validMarketHolds(fake),false)
 console.log('ROTLINE_ACTUAL_HOLD_LIFECYCLE '+JSON.stringify({stock:stock.id,day,old:oldItems.length,new:actualNew.length,shipmentIDs:actualNew,sameStockCash:true,actualCancel:true,nonOwnerCancelDenied:true,deathCleared:true,strictRestore:true,globalLimit:marketHoldLimit}))
})
