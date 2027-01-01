import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {quantityFixture} from '../tests/market-quantity-fixture.ts'
import {market} from '../inventory/market.ts'
import {rootOf} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,stock}=quantityFixture(ids),initialIds=new Set(Object.keys(world.store.items))
await playtest({world,production:true,port:5433,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const [a,b]=await Promise.all([open('quantity-buyer',ids[0]),open('quantity-peer',ids[1])]);await b.page.setViewportSize({width:800,height:600})
 const row=(x,id)=>x.page.locator('#kit [data-id="'+id+'"]'),offer=x=>x.page.locator('#kitTrade'),amount=x=>x.page.locator('#kitTradeCount'),summary=x=>x.page.locator('#kitTradeTotal')
 const bag=async x=>{await x.page.bringToFront();await x.page.keyboard.press('i');await x.wait(()=>x.inventory?.roots.some(r=>r.id===market),'actual reachable caravan inventory');await row(x,stock.id).waitFor()}
 const pick=async(x,id)=>{await x.page.bringToFront();await row(x,id).click();await offer(x).waitFor();await x.page.waitForTimeout(120);await amount(x).scrollIntoViewIfNeeded()}
 const choose=async(x,n)=>{await amount(x).fill(String(n));await x.page.waitForTimeout(100);assert.equal(await amount(x).inputValue(),String(n))}
 const waitOffer=async(x,regex)=>{await x.page.waitForFunction(({pattern,selector})=>new RegExp(pattern).test(document.querySelector(selector)?.textContent??''),{pattern:regex.source,selector:'#kitTrade'})}
 const confirm=async(x,regex)=>{const n=x.receipts.length;await offer(x).click();await waitOffer(x,regex);assert.equal(x.receipts.length,n);return n}
 async function execute(x,n){await offer(x).click();await x.wait(()=>x.receipts.length>n,'actual trade receipt');const r=x.receipts.at(-1);assert.equal(r.code,'OK',JSON.stringify(r));await x.wait(()=>x.inventory?.rev>=r.state&&!x.inventory.work,'actual stock receipt');return r}
 await bag(a);await bag(b);await pick(a,stock.id);await choose(a,0);assert.ok(await offer(a).isDisabled());assert.match(await summary(a).textContent(),/Укажите от 1 до 4/)
 await a.page.locator('#kitTradeAll').click();assert.equal(await amount(a).inputValue(),'4');assert.match(await summary(a).textContent(),/Всего: 47 очк/);await choose(a,3);assert.match(await summary(a).textContent(),/Всего: 35 очк/)
 await a.shot('actual-market-three-quote');const an=await confirm(a,/Подтвердить.*3 шт.*35 очк/);await a.shot('actual-market-three-confirm')
 await pick(b,stock.id);await choose(b,3);const bn=await confirm(b,/Подтвердить.*3 шт.*35 очк/);await b.shot('actual-market-compact-confirm')
 await a.page.bringToFront();await execute(a,an)
 await b.wait(()=>b.inventory.items.some(v=>v.id===stock.id&&v.count===1),'peer sees finite leftover');await waitOffer(b,/^Купить.*1 шт.*16 очк/);assert.equal(await amount(b).inputValue(),'1');assert.equal(b.receipts.length,bn);await b.shot('actual-market-peer-updated-stale-confirmation')
 const snapshot=read(),purchased=Object.values(snapshot.store.items).find(v=>!initialIds.has(v.id)&&v.definitionId==='med_01'&&rootOf(snapshot.store,v).owner===ids[0]);assert.ok(purchased&&purchased.count===3);assert.equal(snapshot.players[ids[0]].marketCredit,65);assert.equal(snapshot.store.market.cash,195);assert.ok(!b.inventory.items.some(v=>v.id===purchased.id))
 await pick(a,purchased.id);await choose(a,2);assert.match(await summary(a).textContent(),/Всего: 17 очк/);const sn=await confirm(a,/Подтвердить.*2 шт.*17 очк/);await a.shot('actual-market-sell-two-confirm');await execute(a,sn)
 await b.wait(()=>b.inventory.items.some(v=>v.parent===market&&v.definitionId==='med_01'&&v.id!==stock.id&&v.count===2),'peer actual sold stack');const after=read(),sold=Object.values(after.store.items).find(v=>v.parent===market&&v.definitionId==='med_01'&&v.id!==stock.id&&v.count===2);assert.ok(sold&&sold.id!==purchased.id);assert.equal(after.store.items[purchased.id].count,1);assert.equal(after.players[ids[0]].marketCredit,82);assert.equal(after.players[ids[1]].marketCredit,100);assert.equal(after.store.market.cash,178)
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const [c,d]=await Promise.all([open('quantity-buyer-restart',ids[0]),open('quantity-peer-restart',ids[1])]);await bag(c);await bag(d);assert.ok(c.inventory.items.some(v=>v.id===purchased.id&&v.count===1));assert.ok(d.inventory.items.some(v=>v.id===sold.id&&v.count===2));assert.equal(c.inventory.money,82);assert.equal(d.inventory.money,100);assert.equal(d.inventory.trader,178);await pick(d,sold.id);await d.shot('actual-market-after-restart')
 console.log('ROTLINE_ACTUAL_MARKET_QUANTITY '+JSON.stringify({buy:3,buyPrice:35,sell:2,sellPrice:17,stockId:stock.id,purchasedId:purchased.id,soldId:sold.id,buyerCredit:82,peerCredit:100,traderCash:178,peerStaleConfirmationReset:true,restart:true}))
})
