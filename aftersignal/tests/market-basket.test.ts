import assert from 'node:assert/strict'
import test from 'node:test'
import {quantityFixture} from './market-quantity-fixture.ts'
import {beginInventory,advanceInventory,byCommand,ref} from '../inventory/commands.ts'
import {market,quote} from '../inventory/market.ts'
import {quoteBasket,quoteAmount} from '../inventory/market-price.ts'
import {view} from '../inventory/access.ts'
import {rootOf,bin,children,verify,load,used,issue} from '../inventory/ledger.ts'
import {ground,limit,refresh,stow,carrying} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import type {Request,Thing} from '../inventory/model.ts'
type Fixture=ReturnType<typeof quantityFixture>
let serial=0
function basket(f:Fixture,id:string,lines:[Thing,number][],value?:number):Request{
 const offers=view(f.w,id).quotes!,total=quoteBasket(lines.map(([v,count])=>({definitionId:v.definitionId,basis:offers[v.id],count})))
 return {v:1,type:'TradeBasket',commandId:'basket-'+(++serial),inputSeq:serial,from:ref(f.counter),basket:lines.map(([v,count])=>({from:ref(bin(f.s,v.parent)!),itemId:v.id,itemRev:v.rev,count})),option:String(value??total?.value??1)}
}
function commit(f:Fixture,id:string,c:Request){
 const result=beginInventory(f.w,id,c);if(result)return result
 const active=f.w.players[id].packing;assert.ok(active);f.w.t=active.until;advanceInventory(f.w,id,false)
 const receipt=byCommand(f.s,id,c.commandId);assert.ok(receipt);return receipt
}
// All economic/physical fields including exact identities, root contents and
// revisions. Only existing naturally advancing thermal clocks are excluded.
const physical=(f:Fixture)=>structuredClone([f.s.serial,f.s.rev,Object.fromEntries(Object.entries(f.s.items).map(([id,{aged,tempC,warm,cooled,fluid,...v}])=>{if(!fluid)return [id,v];const {tempC:temperature,warm:thermal,...liquid}=fluid;return [id,{...v,fluid:liquid}]})),Object.fromEntries(Object.entries(f.s.roots).map(([id,{lastCold,cold,...v}])=>[id,v])),f.s.market,f.ids.map(id=>f.w.players[id].marketCredit)])
const pantry=(f:Fixture)=>children(f.s,f.counter).find(v=>v.definitionId==='pantry_07'&&v.count===4)!
function actualPurchase(f:Fixture){
 const food=pantry(f),original=carrying(f.s,'p','med_01')!;assert.ok(food&&original&&original.count>=2)
 const oldIds=new Set(Object.keys(f.s.items)),request=basket(f,'p',[[f.stock,1],[food,1]])
 assert.equal(Number(request.option),16);assert.equal(commit(f,'p',request).code,'OK')
 const bought=Object.values(f.s.items).filter(v=>!oldIds.has(v.id)&&rootOf(f.s,v).owner==='p'),bandage=bought.find(v=>v.definitionId==='med_01')!,galette=bought.find(v=>v.definitionId==='pantry_07')!
 assert.ok(bandage&&galette&&bandage.count===1&&galette.count===1);return {food,original,bandage,galette,bought,request}
}
test('Native two-ID basket uses one rounding, exact physical split/full, peer stale and actual durable receipt',()=>{
 const f=quantityFixture(),food=pantry(f),oldStock=f.stock,oldFood=food,oldItems=new Set(Object.keys(f.s.items)),q=view(f.w,'p').quotes!
 const buyLines=[[oldStock,1],[food,1]] as [Thing,number][];assert.equal(q[oldStock.id].value+q[food.id].value,17);assert.equal(quoteBasket(buyLines.map(([v,count])=>({definitionId:v.definitionId,basis:q[v.id],count})))?.value,16)
 const wrong=basket(f,'p',buyLines,17),before=physical(f);assert.equal(commit(f,'p',wrong).code,'STALE_CONTAINER');assert.deepEqual(physical(f),before)
 const stale=basket(f,'q',buyLines),{original,bandage,galette,request}=actualPurchase(f)
 assert.equal(f.w.players.p.marketCredit,84);assert.equal(f.s.market!.cash,176);assert.equal(f.s.market!.trades,1);assert.equal(oldStock.count,3);assert.equal(oldFood.count,3);assert.equal(f.s.items[oldStock.id],oldStock);assert.equal(f.s.items[food.id],oldFood);assert.ok(!oldItems.has(bandage.id)&&!oldItems.has(galette.id));assert.equal(view(f.w,'q').quotes?.[bandage.id],undefined)
 const after=physical(f);assert.equal(commit(f,'q',stale).code,'STALE_CONTAINER');assert.equal(commit(f,'p',request).code,'OK');assert.deepEqual(physical(f),after)
 const sellView=view(f.w,'p').quotes!,basis=sellView[original.id];assert.equal(basis.stock,3);assert.equal(quoteAmount(basis,1),7)
 const separate=quoteBasket([{definitionId:'med_01',basis,count:1},{definitionId:'med_01',basis:sellView[bandage.id],count:1}])!;assert.equal(separate.value,13);assert.equal(quoteBasket([{definitionId:'med_01',basis,count:2}])!.value,13);assert.equal(quoteBasket([{definitionId:'med_01',basis:sellView[bandage.id],count:1},{definitionId:'med_01',basis,count:1}])!.value,13)
 const serialBefore=f.s.serial,sale=basket(f,'p',[[original,1],[bandage,1]]);assert.equal(Number(sale.option),13);assert.equal(commit(f,'p',sale).code,'OK')
 assert.equal(f.w.players.p.marketCredit,97);assert.equal(f.w.players.q.marketCredit,100);assert.equal(f.s.market!.cash,163);assert.equal(f.s.market!.trades,2);assert.equal(original.count,1);assert.equal(f.s.items[original.id],original);assert.equal(f.s.items[bandage.id],bandage);assert.equal(bandage.parent,market);const split=children(f.s,f.counter).find(v=>v.definitionId==='med_01'&&v.id!==oldStock.id&&v.id!==bandage.id)!;assert.ok(split&&split.count===1);assert.equal(f.s.serial,serialBefore+1)
 const snapshot=JSON.parse(JSON.stringify(f.w)),r=restore(snapshot,f.w.region,f.scene);assert.deepEqual(r.store!.items,snapshot.store.items);assert.deepEqual(r.store!.market,snapshot.store.market);assert.equal(r.players.p.marketCredit,97);assert.ok(verify(r.store!))
 console.log('ROTLINE_BASKET_ATOMIC '+JSON.stringify({buy:16,individualBuy:17,sell:13,individualSell:14,bought:[bandage.id,galette.id],full:bandage.id,partial:split.id,credit:97,cash:163,trades:f.s.market!.trades,stale:'STALE_CONTAINER',sameExistingIdentity:true}))
})
test('Combined actual destinations fail atomically even if each individual line fits; mixed/duplicate/credit denied',()=>{
 const f=quantityFixture(),food=pantry(f),stock=f.stock,p=f.w.players.p,original=carrying(f.s,'p','med_01')!
 const rows=[[stock,1],[food,1]] as [Thing,number][]
 let before=physical(f),dup=basket(f,'p',[[stock,1],[stock,1]],23),mixed=basket(f,'p',[[stock,1],[original,1]],1)
 assert.equal(commit(f,'p',dup).code,'BAD_COMMAND');assert.equal(commit(f,'p',mixed).code,'BAD_COMMAND');assert.deepEqual(physical(f),before)
 p.marketCredit=15;before=physical(f);assert.equal(commit(f,'p',basket(f,'p',rows)).code,'INSUFFICIENT');assert.deepEqual(physical(f),before);p.marketCredit=100
 // Real ordinary actor carrying destinations: keep 145–156 grams free.
 const groundRoot=ground(f.s,p,'Запас для проверки общей нагрузки')
 for(let i=0;i<24;i++){
  const n=Math.min(250,Math.floor((limit(p)-load(f.s,'p')-145)/12));if(n<=0)break
  const v=issue(f.s,groundRoot,'ammo_01',n,f.w.t),m=stow(f.s,'p',v,n,limit(p),false,p);refresh(f.w,'p');assert.equal(m.code,'')
 }
 assert.ok(limit(p)-load(f.s,'p')>=130&&limit(p)-load(f.s,'p')<190)
 assert.equal(stow(f.s,'p',stock,1,limit(p),true,p).code,'');assert.equal(stow(f.s,'p',food,1,limit(p),true,p).code,'')
 before=physical(f);assert.equal(commit(f,'p',basket(f,'p',rows)).code,'OVERLOAD');assert.deepEqual(physical(f),before);assert.ok(verify(f.s))
 const sale=quantityFixture(),purchase=actualPurchase(sale),marketCapacity=sale.counter.capacityMl;sale.counter.capacityMl=used(sale.s,sale.counter)+120
 // Each 120ml bandage can be sold separately, but two can't fit together.
 before=physical(sale);assert.equal(commit(sale,'p',basket(sale,'p',[[purchase.original,1],[purchase.bandage,1]])).code,'NO_VOLUME');assert.deepEqual(physical(sale),before);sale.counter.capacityMl=marketCapacity;assert.ok(verify(sale.s))
 console.log('ROTLINE_BASKET_ROLLBACK '+JSON.stringify({actualFreeGrams:limit(p)-load(f.s,'p'),bothIndividuallyFit:true,combinedPurchase:'OVERLOAD',combinedSale:'NO_VOLUME',idsAndBalancesExact:true}))
})
