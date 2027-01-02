import assert from 'node:assert/strict'
import test from 'node:test'
import {quantityFixture} from './market-quantity-fixture.ts'
import {beginInventory,advanceInventory,byCommand,ref,validRequest} from '../inventory/commands.ts'
import {market} from '../inventory/market.ts'
import {quoteDeal,quoteBasket,quoteAmount,mixedOption} from '../inventory/market-price.ts'
import {view} from '../inventory/access.ts'
import {rootOf,bin,children,verify,load,used,issue,move} from '../inventory/ledger.ts'
import {ground,limit,refresh,stow,carrying} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import type {Request,Thing} from '../inventory/model.ts'
type Fixture=ReturnType<typeof quantityFixture>
let serial=0
function deal(f:Fixture,id:string,lines:[Thing,number][],option?:string):Request{
 const quotes=view(f.w,id).quotes!,q=quoteDeal(lines.map(([v,count])=>({definitionId:v.definitionId,basis:quotes[v.id],count})))
 return {v:1,type:'TradeBasket',commandId:'mixed-'+(++serial),inputSeq:serial,from:ref(f.counter),basket:lines.map(([v,count])=>({from:ref(bin(f.s,v.parent)!),itemId:v.id,itemRev:v.rev,count})),option:option??q!.option}
}
function commit(f:Fixture,id:string,c:Request){
 const receipt=beginInventory(f.w,id,c);if(receipt)return receipt
 const active=f.w.players[id].packing;assert.ok(active);f.w.t=active.until;advanceInventory(f.w,id,false)
 const result=byCommand(f.s,id,c.commandId);assert.ok(result);return result
}
const pantry=(f:Fixture)=>children(f.s,f.counter).find(v=>v.definitionId==='pantry_07'&&v.count===4)!
const own=(f:Fixture)=>carrying(f.s,'p','med_01')!
const physical=(f:Fixture)=>structuredClone([f.s.serial,f.s.rev,Object.fromEntries(Object.entries(f.s.items).map(([id,{aged,tempC,warm,cooled,fluid,...v}])=>{if(!fluid)return [id,v];const {tempC:temperature,warm:thermal,...liquid}=fluid;return [id,{...v,fluid:liquid}]})),Object.fromEntries(Object.entries(f.s.roots).map(([id,{lastCold,cold,...v}])=>[id,v])),f.s.market,f.ids.map(id=>f.w.players[id].marketCredit)])
const noEscrow=(f:Fixture)=>{assert.ok(!bin(f.s,'trade/escrow'));assert.ok(!Object.values(f.s.items).some(v=>v.parent==='trade/escrow'));assert.ok(verify(f.s))}
function nearLimit(f:Fixture){const s=f.s,p=f.w.players.p,floor=ground(s,p,'Запас для проверки взаимозачёта')
 for(let i=0;i<24;i++){const n=Math.min(250,Math.floor((limit(p)-load(s,'p')-14)/12));if(n<=0)break;const x=issue(s,floor,'ammo_01',n,f.w.t);assert.equal(stow(s,'p',x,n,limit(p),false,p).code,'');refresh(f.w,'p')}
 assert.ok(limit(p)-load(s,'p')>=14&&limit(p)-load(s,'p')<=25)
}
test('Real mixed deal, one signed net rounding, exact partial IDs, canonical signed protocol, true zero settlement and duplicate receipt',()=>{
 const f=quantityFixture(),original=own(f),q=view(f.w,'p').quotes!,lines:[[Thing,number],[Thing,number]]=[[f.stock,1],[original,1]],values=lines.map(([v,count])=>({definitionId:v.definitionId,basis:q[v.id],count}))
 assert.equal(quoteAmount(q[f.stock.id],1),12);assert.equal(quoteAmount(q[original.id],1),6);assert.equal(quoteBasket(values),undefined)
 const total=quoteDeal(values)!;assert.equal(total.option,'net:5');assert.equal(total.net,5);assert.equal(quoteDeal(values.slice().reverse())?.option,total.option)
 assert.ok(mixedOption('net:0')&&mixedOption('net:-6')&&mixedOption('net:5'));assert.ok(!mixedOption('net:-0')&&!mixedOption('net:05')&&!mixedOption('net:+1')&&!mixedOption('net:1.0'))
 const wrong=deal(f,'p',lines,'net:6'),before=physical(f);assert.equal(commit(f,'p',wrong).code,'STALE_CONTAINER');assert.deepEqual(physical(f),before)
 assert.equal(commit(f,'p',deal(f,'p',lines,'5')).code,'BAD_COMMAND');assert.deepEqual(physical(f),before)
 assert.equal(commit(f,'p',deal(f,'p',[[f.stock,1]],'net:0')).code,'BAD_COMMAND');assert.deepEqual(physical(f),before)
 assert.ok(!validRequest(deal(f,'p',lines,'net:-0')))
 f.w.players.p.marketCredit=4;const insufficient=physical(f);assert.equal(commit(f,'p',deal(f,'p',lines)).code,'INSUFFICIENT');assert.deepEqual(physical(f),insufficient)
 f.w.players.p.marketCredit=5;const oldIds=new Set(Object.keys(f.s.items)),oldSerial=f.s.serial,request=deal(f,'p',lines)
 assert.equal(commit(f,'p',request).code,'OK');assert.equal(f.w.players.p.marketCredit,0);assert.equal(f.s.market!.cash,165);assert.equal(f.s.market!.trades,1);assert.equal(f.stock.count,3);assert.equal(original.count,1);assert.equal(f.s.serial,oldSerial+2)
 const added=Object.values(f.s.items).filter(x=>!oldIds.has(x.id));assert.equal(added.length,2);const bought=added.find(x=>rootOf(f.s,x).owner==='p')!,sold=added.find(x=>x.parent===market)!;assert.ok(bought&&sold);assert.equal(bought.count,1);assert.equal(sold.count,1);assert.equal(f.s.items[f.stock.id],f.stock);assert.equal(f.s.items[original.id],original);noEscrow(f)
 const after=physical(f);assert.equal(commit(f,'p',request).code,'OK');assert.deepEqual(physical(f),after)
 const z=quantityFixture(),old=own(z);assert.equal(old.count,2);z.w.players.p.marketCredit=0;z.s.market!.cash=0
 const zero=deal(z,'p',[[z.stock,1],[old,2]]);assert.equal(zero.option,'net:0');assert.equal(commit(z,'p',zero).code,'OK');assert.equal(z.w.players.p.marketCredit,0);assert.equal(z.s.market!.cash,0);assert.equal(z.s.market!.trades,1);assert.equal(old.parent,market);assert.equal(z.s.items[old.id],old);noEscrow(z)
 console.log('ROTLINE_REAL_MIXED_NET '+JSON.stringify({individualBuy:12,individualSale:6,separateNet:6,actualMixedNet:5,zero:true,bought:bought.id,sold:sold.id,exactExistingIdentity:true,oneReceipt:true}))
})
test('Actual simultaneous full market and overloaded actor, true net credit, failed mixed shadow rollback, real peer staleness and restart',()=>{
 const f=quantityFixture(),p=f.w.players.p,original=own(f),food=pantry(f);assert.equal(original.count,2);assert.ok(food);nearLimit(f);const free=limit(p)-load(f.s,'p'),volume=used(f.s,f.counter);f.counter.capacityMl=volume;p.marketCredit=0
 assert.equal(stow(f.s,'p',food,1,limit(p),true,p).code,'OVERLOAD');assert.equal(move(f.s,original,f.counter,2,{preview:true}).code,'NO_VOLUME')
 p.marketCredit=100;const bad=deal(f,'p',[[food,2],[original,1]]),before=physical(f);assert.equal(commit(f,'p',bad).code,'OVERLOAD');assert.deepEqual(physical(f),before);noEscrow(f);p.marketCredit=0
 f.s.market!.cash=5;const noCash=physical(f);assert.equal(commit(f,'p',deal(f,'p',[[food,1],[original,2]])).code,'INSUFFICIENT');assert.deepEqual(physical(f),noCash);f.s.market!.cash=160
 const good=deal(f,'p',[[food,1],[original,2]]);assert.equal(good.option,'net:-6')
 const stale=deal(f,'q',[[food,1]]),ids=new Set(Object.keys(f.s.items)),priorSerial=f.s.serial
 assert.equal(commit(f,'p',good).code,'OK');assert.equal(p.marketCredit,6);assert.equal(f.s.market!.cash,154);assert.equal(f.s.market!.trades,1);assert.equal(original.parent,market);assert.equal(f.s.items[original.id],original);assert.equal(food.count,3);assert.equal(f.s.serial,priorSerial+1);assert.equal(used(f.s,f.counter),volume-20);assert.equal(limit(p)-load(f.s,'p'),free-10)
 const bought=Object.values(f.s.items).find(v=>!ids.has(v.id)&&v.definitionId==='pantry_07')!;assert.ok(bought&&rootOf(f.s,bought).owner==='p');assert.equal(view(f.w,'q').quotes?.[bought.id],undefined)
 const after=physical(f);assert.equal(commit(f,'q',stale).code,'STALE_CONTAINER');assert.deepEqual(physical(f),after);noEscrow(f)
 const saved=JSON.parse(JSON.stringify(f.w)),restored=restore(saved,f.w.region,f.scene);assert.equal(restored.players.p.marketCredit,6);assert.equal(restored.store!.market!.cash,154);assert.equal(rootOf(restored.store!,restored.store!.items[bought.id]).owner,'p');assert.equal(restored.store!.items[original.id].parent,market);assert.ok(!bin(restored.store!,'trade/escrow')&&verify(restored.store!))
 console.log('ROTLINE_REAL_MIXED_CAPACITY '+JSON.stringify({actualFreeGrams:free,finalFreeGrams:free-10,fullMarket:volume,finalMarket:volume-20,individualBuy:'OVERLOAD',individualSale:'NO_VOLUME',rollback:'OVERLOAD',net:-6,credit:6,cash:154,bought:bought.id,soldFull:original.id,peerStale:true,restart:true,noEscrow:true}))
})
