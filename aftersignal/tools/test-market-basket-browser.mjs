import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {quantityFixture} from '../tests/market-quantity-fixture.ts'
import {market} from '../inventory/market.ts'
import {rootOf,children} from '../inventory/ledger.ts'
import {carrying} from '../inventory/actors.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,stock,s,counter}=quantityFixture(ids),food=children(s,counter).find(v=>v.definitionId==='pantry_07'&&v.count===4),original=carrying(s,ids[0],'med_01'),oldIds=new Set(Object.keys(s.items));assert.ok(food&&original)
await playtest({world,production:true,port:5435,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const [a,b]=await Promise.all([open('basket-buyer',ids[0]),open('basket-peer',ids[1])]);await b.page.setViewportSize({width:800,height:600})
 const row=(x,id)=>x.page.locator('#kit [data-id="'+id+'"]'),shortcut=x=>x.page.locator('#kitBasket'),commit=x=>x.page.locator('#kitBasketCommit'),total=x=>x.page.locator('#kitBasketTotal')
 const bag=async x=>{await x.page.bringToFront();await x.page.keyboard.press('i');await x.wait(()=>x.inventory?.roots.some(r=>r.id===market),'actual reachable caravan');await shortcut(x).waitFor()}
 const add=async(x,id,n=1)=>{await x.page.bringToFront();await row(x,id).click();await x.page.locator('#kitBasketAdd').waitFor();await x.page.waitForTimeout(120);const count=x.page.locator('#kitTradeCount');if(await count.isEnabled())await count.fill(String(n));else assert.equal(n,1);await x.page.locator('#kitBasketAdd').click()}
 const show=async x=>{await x.page.bringToFront();await shortcut(x).click();await commit(x).waitFor();await x.page.waitForTimeout(120)}
 const waitText=async(x,regex)=>x.page.waitForFunction(({pattern})=>new RegExp(pattern).test(document.querySelector('#kitBasketCommit')?.textContent??''),{pattern:regex.source})
 async function confirm(x,regex){const n=x.receipts.length;await commit(x).click();await waitText(x,regex);assert.equal(x.receipts.length,n);return n}
 async function execute(x,n){await commit(x).click();await x.wait(()=>x.receipts.length>n,'actual entire basket receipt');const r=x.receipts.at(-1);assert.equal(r.code,'OK',JSON.stringify(r));await x.wait(()=>x.inventory?.rev>=r.state&&!x.inventory.work,'actual ledger frame');return r}
 await bag(a);await bag(b)
 for(const x of [a,b]){await add(x,stock.id);await add(x,food.id);await show(x);assert.match(await total(x).textContent(),/Всего: 16 очк/);assert.equal(await x.page.locator('#kitDetail .basketLine').count(),2)}
 await a.page.bringToFront();const an=await confirm(a,/Подтвердить.*Купить.*позиций: 2.*16 очк/);await a.shot('actual-basket-buy-confirm')
 await b.page.bringToFront();const bn=await confirm(b,/Подтвердить.*Купить.*позиций: 2.*16 очк/);await b.shot('actual-basket-compact-confirm')
 await a.page.bringToFront();await execute(a,an)
 await b.wait(()=>b.inventory.items.some(v=>v.id===stock.id&&v.count===3)&&b.inventory.items.some(v=>v.id===food.id&&v.count===3),'peer sees both finite leftovers');await waitText(b,/^Купить.*позиций: 2.*19 очк/);assert.equal(b.receipts.length,bn);await b.shot('actual-basket-peer-reset')
 const snapshot=read(),bought=Object.values(snapshot.store.items).filter(v=>!oldIds.has(v.id)&&rootOf(snapshot.store,v).owner===ids[0]),bandage=bought.find(v=>v.definitionId==='med_01'),galette=bought.find(v=>v.definitionId==='pantry_07');assert.ok(bandage&&galette&&bandage.count===1&&galette.count===1);assert.equal(snapshot.players[ids[0]].marketCredit,84);assert.equal(snapshot.store.market.cash,176);assert.equal(snapshot.store.market.trades,1);assert.ok(!b.inventory.items.some(v=>v.id===bandage.id||v.id===galette.id))
 await add(a,original.id);await add(a,bandage.id);await show(a);assert.match(await total(a).textContent(),/Всего: 13 очк/);assert.equal(await a.page.locator('#kitDetail .basketLine').count(),2);const sn=await confirm(a,/Подтвердить.*Продать.*позиций: 2.*13 очк/);await a.shot('actual-basket-sale-confirm');await execute(a,sn)
 await b.wait(()=>b.inventory.items.some(v=>v.id===bandage.id&&v.parent===market)&&b.inventory.items.filter(v=>v.parent===market&&v.definitionId==='med_01').length===3,'peer sees both real sale IDs');const after=read(),split=Object.values(after.store.items).find(v=>v.parent===market&&v.definitionId==='med_01'&&v.id!==stock.id&&v.id!==bandage.id);assert.ok(split&&split.count===1);assert.equal(after.store.items[original.id].count,1);assert.equal(after.store.items[bandage.id].parent,market);assert.equal(after.store.items[galette.id].count,1);assert.equal(after.players[ids[0]].marketCredit,97);assert.equal(after.players[ids[1]].marketCredit,100);assert.equal(after.store.market.cash,163);assert.equal(after.store.market.trades,2)
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const [c,d]=await Promise.all([open('basket-owner-restart',ids[0]),open('basket-peer-restart',ids[1])]);await bag(c);await bag(d);assert.equal(c.inventory.money,97);assert.equal(d.inventory.money,100);assert.equal(d.inventory.trader,163);assert.ok(c.inventory.items.some(v=>v.id===galette.id&&v.count===1));assert.ok(d.inventory.items.some(v=>v.id===split.id&&v.count===1)&&d.inventory.items.some(v=>v.id===bandage.id&&v.count===1));await d.shot('actual-basket-after-restart')
 console.log('ROTLINE_ACTUAL_BASKET '+JSON.stringify({buy:16,sell:13,bought:[bandage.id,galette.id],soldFull:bandage.id,soldPartial:split.id,credit:97,peer:100,cash:163,trades:2,staleConfirmationReset:true,restart:true}))
})
