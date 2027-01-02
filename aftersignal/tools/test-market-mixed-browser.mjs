import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {quantityFixture} from '../tests/market-quantity-fixture.ts'
import {market} from '../inventory/market.ts'
import {rootOf,children,verify,bin} from '../inventory/ledger.ts'
import {carrying} from '../inventory/actors.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,stock,s,counter}=quantityFixture(ids),food=children(s,counter).find(v=>v.definitionId==='pantry_07'&&v.count===4),original=carrying(s,ids[0],'med_01'),oldIds=new Set(Object.keys(s.items));assert.ok(food&&original&&original.count===2)
// Actual no starting credit: a signed net-credit trade works, a stand-alone buy does not.
world.players[ids[0]].marketCredit=0
await playtest({world,production:true,port:5479,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const [a,b]=await Promise.all([open('mixed-buyer',ids[0]),open('mixed-peer',ids[1])]);await b.page.setViewportSize({width:800,height:600})
 const row=(x,id)=>x.page.locator('#kit [data-id="'+id+'"]'),shortcut=x=>x.page.locator('#kitBasket'),commit=x=>x.page.locator('#kitBasketCommit'),total=x=>x.page.locator('#kitBasketTotal')
 const bag=async x=>{await x.page.bringToFront();await x.page.keyboard.press('i');await x.wait(()=>x.inventory?.roots.some(r=>r.id===market),'actual reachable caravan');await shortcut(x).waitFor()}
 const add=async(x,id,n=1)=>{await x.page.bringToFront();await row(x,id).click();await x.page.locator('#kitBasketAdd').waitFor();await x.page.waitForTimeout(120);const count=x.page.locator('#kitTradeCount');if(await count.isEnabled())await count.fill(String(n));else assert.equal(n,1);await x.page.locator('#kitBasketAdd').click()}
 const show=async x=>{await x.page.bringToFront();await shortcut(x).click();await commit(x).waitFor();await x.page.waitForTimeout(120)}
 const waitText=async(x,regex)=>x.page.waitForFunction(({pattern})=>new RegExp(pattern).test(document.querySelector('#kitBasketCommit')?.textContent??''),{pattern:regex.source})
 await bag(a);await bag(b)
 await a.page.bringToFront();await row(a,food.id).click();await a.page.locator('#kitTrade').waitFor();assert.ok(await a.page.locator('#kitTrade').isDisabled());assert.ok(await a.page.locator('#kitBasketAdd').isEnabled());await a.shot('actual-mixed-no-credit')
 await add(a,food.id);await add(a,original.id,2);await show(a);assert.match(await total(a).textContent(),/Получите: 6 очк/);assert.match(await total(a).textContent(),/Ваш баланс 0 → 6/);assert.match(await a.page.locator('#kitDetail').textContent(),/Получаю.*Галеты.*Отдаю.*Бинт/);assert.equal(await a.page.locator('#kitDetail .basketLine').count(),2)
 await add(b,food.id);await show(b);await b.page.bringToFront();const bn=b.receipts.length;await commit(b).click();await waitText(b,/Подтвердить.*Купить/);await b.shot('actual-mixed-peer-preface')
 await a.page.bringToFront();const n=a.receipts.length;await commit(a).click();await waitText(a,/Подтвердить.*Обменять.*Получите: 6/);assert.equal(a.receipts.length,n);assert.equal(read().players[ids[0]].marketCredit,0);await a.shot('actual-mixed-confirm-full')
 await a.page.setViewportSize({width:800,height:600});await a.shot('actual-mixed-confirm-compact');await commit(a).click();await a.wait(()=>a.receipts.length>n,'actual entire mixed receipt');const receipt=a.receipts.at(-1);assert.equal(receipt.code,'OK');await a.wait(()=>a.inventory?.rev>=receipt.state&&!a.inventory.work,'actual mixed ledger frame')
 await b.wait(()=>b.inventory.items.some(v=>v.id===food.id&&v.count===3)&&b.inventory.items.some(v=>v.id===original.id&&v.parent===market),'peer sees real finite purchase/sale');await waitText(b,/^Купить/);assert.equal(b.receipts.length,bn);await b.shot('actual-mixed-peer-reset')
 const after=read(),bought=Object.values(after.store.items).find(v=>!oldIds.has(v.id)&&v.definitionId==='pantry_07'&&rootOf(after.store,v).owner===ids[0]);assert.ok(bought&&bought.count===1);assert.equal(after.store.items[original.id].parent,market);assert.equal(after.store.items[original.id].count,2);assert.equal(after.players[ids[0]].marketCredit,6);assert.equal(after.players[ids[1]].marketCredit,100);assert.equal(after.store.market.cash,154);assert.equal(after.store.market.trades,1);assert.ok(!bin(after.store,'trade/escrow')&&verify(after.store));assert.ok(!b.inventory.items.some(v=>v.id===bought.id))
 await a.page.bringToFront();await a.shot('actual-mixed-received')
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const [c,d]=await Promise.all([open('mixed-after-restart',ids[0]),open('mixed-peer-after-restart',ids[1])]);await bag(c);await bag(d);assert.equal(c.inventory.money,6);assert.equal(d.inventory.money,100);assert.equal(c.inventory.trader,154);assert.ok(c.inventory.items.some(v=>v.id===bought.id&&v.count===1));assert.ok(d.inventory.items.some(v=>v.id===original.id&&v.count===2&&v.parent===market));assert.ok(!bin(read().store,'trade/escrow')&&verify(read().store));await d.shot('actual-mixed-restart')
 console.log('ROTLINE_ACTUAL_MIXED '+JSON.stringify({net:-6,player:[0,6],peer:100,caravan:[160,154],fullID:original.id,boughtSplit:bought.id,leftMarket:3,trades:1,stalePeerConfirmReset:true,actualRestart:true,noEscrow:true,viewports:[[1280,720],[800,600]]}))
})
