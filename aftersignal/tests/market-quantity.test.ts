import assert from 'node:assert/strict'
import test from 'node:test'
import {quantityFixture} from './market-quantity-fixture.ts'
import {beginInventory,advanceInventory,byCommand,ref} from '../inventory/commands.ts'
import {quote,market,exchange} from '../inventory/market.ts'
import {quoteAmount,cost} from '../inventory/market-price.ts'
import {view} from '../inventory/access.ts'
import {rootOf,bin,children,verify,load,used,issue} from '../inventory/ledger.ts'
import {ground,limit,refresh,stow} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import type {Request,Thing} from '../inventory/model.ts'
let serial=0
function trade(f:ReturnType<typeof quantityFixture>,v:Thing,count:number,price=quote(f.s,v,count).value):Request{
 return {v:1,type:'Trade',commandId:'quantity-'+(++serial),inputSeq:serial,from:ref(bin(f.s,v.parent)!),to:ref(f.counter),itemId:v.id,itemRev:v.rev,count,option:String(price)}
}
function commit(f:ReturnType<typeof quantityFixture>,id:string,c:Request){
 const result=beginInventory(f.w,id,c);if(result)return result
 const active=f.w.players[id].packing;assert.ok(active);f.w.t=active.until;advanceInventory(f.w,id,false)
 const receipt=byCommand(f.s,id,c.commandId);assert.ok(receipt);return receipt
}
// advanceInventory performs the existing elapsed-time `decay` before every
// completion (even a rejected one). Compare all economic/physical fields
// including IDs, counts, parent/slot, revisions, condition, fluid amount and
// charges; exclude only the documented continuously advancing thermal clock.
const physical=(f:ReturnType<typeof quantityFixture>)=>{
 const items=Object.fromEntries(Object.entries(f.s.items).map(([id,{aged,tempC,warm,cooled,fluid,...v}])=>{if(!fluid)return [id,v];const {tempC:temperature,warm:thermal,...liquid}=fluid;return [id,{...v,fluid:liquid}]}))
 const roots=Object.fromEntries(Object.entries(f.s.roots).map(([id,{lastCold,cold,...v}])=>[id,v]))
 return structuredClone([f.s.serial,f.s.rev,items,roots,f.s.market,f.ids.map(id=>f.w.players[id].marketCredit)])
}
test('Native daily finite shipment exact amount rounds once; purchase3=35 not36, sale2=17 not18, stale/duplicate and physical IDs persist',()=>{
 const f=quantityFixture(),{w,s,counter,stock}=f,preview=view(w,'p').quotes![stock.id];assert.equal(preview.stock,4);assert.equal(preview.value,12);assert.equal(quoteAmount(preview,3),35);assert.notEqual(quoteAmount(preview,3),preview.value*3)
 assert.equal(cost([{value:3,count:3,condition:.5,scarcity:1,relation:1}]),5)
 const wrong=trade(f,stock,3,36),before=physical(f);assert.equal(commit(f,'p',wrong).code,'STALE_CONTAINER');assert.deepEqual(physical(f),before)
 const a=trade(f,stock,3),b=trade(f,stock,3),oldIds=new Set(Object.keys(s.items));assert.equal(commit(f,'p',a).code,'OK');assert.equal(stock.count,1);assert.equal(w.players.p.marketCredit,65);assert.equal(s.market!.cash,195)
 const purchased=Object.values(s.items).find(v=>!oldIds.has(v.id)&&v.definitionId===stock.definitionId&&rootOf(s,v).owner==='p')!;assert.ok(purchased&&purchased.id!==stock.id);assert.equal(purchased.count,3);assert.equal(purchased.source,stock.source)
 const afterPurchase=physical(f);assert.equal(commit(f,'q',b).code,'STALE_CONTAINER');assert.equal(commit(f,'p',a).code,'OK');assert.deepEqual(physical(f),afterPurchase);assert.equal(w.players.q.marketCredit,100)
 assert.equal(view(w,'q').quotes?.[purchased.id],undefined)
 const sellView=view(w,'p').quotes![purchased.id];assert.equal(sellView.stock,1);assert.equal(sellView.buy,false);assert.equal(sellView.value,9);assert.equal(quoteAmount(sellView,2),17);assert.notEqual(quoteAmount(sellView,2),sellView.value*2)
 const sale=trade(f,purchased,2);assert.equal(commit(f,'p',sale).code,'OK');assert.equal(purchased.count,1);assert.equal(w.players.p.marketCredit,82);assert.equal(s.market!.cash,178);const sold=children(s,counter).find(v=>v.definitionId===stock.definitionId&&v.id!==stock.id)!;assert.ok(sold&&sold.count===2&&sold.id!==purchased.id)
 const snapshot=JSON.parse(JSON.stringify(w)),r=restore(snapshot,w.region,f.scene);assert.deepEqual(r.store!.items,snapshot.store.items);assert.deepEqual(r.store!.market,snapshot.store.market);assert.equal(r.players.p.marketCredit,82);assert.ok(verify(r.store!))
 console.log('ROTLINE_REAL_MARKET_QUANTITY '+JSON.stringify({stock:stock.id,purchased:purchased.id,sold:sold.id,priceBuy:35,multipliedBuy:36,priceSale:17,multipliedSale:18,credit:w.players.p.marketCredit,cash:s.market!.cash,stockCounts:[stock.count,sold.count],stale:'STALE_CONTAINER'}))
})
test('Invalid, unaffordable, full-capacity and distant access leave physical items and balances unchanged',()=>{
 const f=quantityFixture(),{w,s,counter,stock}=f,p=w.players.p
 const exact=()=>physical(f)
 let before=exact();assert.equal(commit(f,'p',trade(f,stock,5)).code,'BAD_COUNT');assert.deepEqual(exact(),before)
 p.marketCredit=34;before=exact();assert.equal(commit(f,'p',trade(f,stock,3)).code,'INSUFFICIENT');assert.deepEqual(exact(),before)
 p.marketCredit=100;const oldIds=new Set(Object.keys(s.items));assert.equal(commit(f,'p',trade(f,stock,3)).code,'OK');const purchased=Object.values(s.items).find(v=>!oldIds.has(v.id)&&v.definitionId===stock.definitionId&&rootOf(s,v).owner==='p')!
 // A legitimate finite container at its actual occupied volume rejects a
 // physical partial deposit without consuming or creating any item/credit.
 const originalCap=counter.capacityMl;counter.capacityMl=used(s,counter);before=exact();assert.equal(commit(f,'p',trade(f,purchased,2)).code,'NO_VOLUME');assert.deepEqual(exact(),before);counter.capacityMl=originalCap
 // Fill actual ordinary carrying destinations through the real ledger, not
 // via a fake capacity result. Loose ammunition is dense enough to reach
 // the actor's existing physical limit with bounded work.
 const q=w.players.q,at=ground(s,q,'Запас для проверки нагрузки')
 for(let i=0;i<24&&limit(q)-load(s,'q')>=12;i++){
  const n=Math.min(250,Math.floor((limit(q)-load(s,'q'))/12));if(n<=0)break
  const v=issue(s,at,'ammo_01',n,w.t),r=stow(s,'q',v,n,limit(q),false,q);refresh(w,'q');if(r.code)break
 }
 before=exact();const code=commit(f,'q',trade(f,stock,1)).code;assert.ok(['OVERLOAD','NO_VOLUME','TOO_HEAVY','NEED_HANDS'].includes(code),code);assert.deepEqual(exact(),before)
 q.x+=50;assert.equal(view(w,'q').quotes,undefined);before=exact();assert.equal(commit(f,'q',trade(f,stock,1)).code,'NO_ACCESS');assert.deepEqual(exact(),before)
 assert.ok(verify(s));console.log('ROTLINE_MARKET_CAPACITY '+JSON.stringify({fullMarket:'NO_VOLUME',carrying:load(s,'q'),limit:limit(q),failedPurchase:code,credit:'INSUFFICIENT',distant:'NO_ACCESS'}))
})
