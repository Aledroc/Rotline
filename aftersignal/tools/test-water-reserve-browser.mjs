import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {hotReserveFixture} from '../tests/water-reserve-fixture.ts'
import {conditions} from '../survival/conditions.ts'
import {rootOf} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=Array.from({length:4},()=>randomUUID()),{world,bottles,expectedMl,expectedStored,expectedCarried}=hotReserveFixture(ids),bottle=bottles[0]
const parse=s=>Number(s.replace(',','.'))
const litres=(s,phrase)=>{const m=s.match(new RegExp('([\\d.,]+) л '+phrase));assert.ok(m,s);return parse(m[1])*1000}
await playtest({world,production:true,port:5440,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const [a,b,c,d]=await Promise.all(ids.map((id,i)=>open('water-active-'+i,id)));await b.page.setViewportSize({width:800,height:600})
 const reserve=x=>x.page.locator('#health[open] #reserves'),waterTitle=x=>reserve(x).locator('h3')
 async function health(x){await x.page.bringToFront();await x.page.keyboard.press('h');await x.page.locator('#health[open]').waitFor();await x.page.locator('#healthStats').click();await reserve(x).locator('h3').waitFor()}
 async function expectReserve(x,ml,n){await x.page.waitForFunction(({ml,n})=>{const s=document.querySelector('#health[open] #reserves h3')?.textContent??'',m=s.match(/([\d.,]+) л · (\d+) чел/);return !!m&&Math.abs(Number(m[1].replace(',','.'))*1000-ml)<2&&Number(m[2])===n},{ml,n});const text=await reserve(x).textContent();assert.match(text,/Этаж базы и площадка у входа/);return text}
 async function rate(x){const t=await reserve(x).textContent(),m=t.match(/при расходе ([\d.,]+) мл\/ч/);assert.ok(m,t);return parse(m[1])}
 await a.wait((_,w)=>Object.values(w.players).filter(p=>p.online).length===4&&w.t>=world.t+100,'four real hot native profiles');await health(a);const before=await expectReserve(a,expectedMl,4),initialRate=await rate(a);assert.ok(initialRate>390&&initialRate<585,initialRate);assert.equal(litres(before,'в вещах'),expectedStored);assert.equal(litres(before,'у участников здесь'),expectedCarried);await a.shot('actual-water-four-hot-reserve')
 await health(b);await expectReserve(b,expectedMl,4);await b.shot('actual-water-compact-reserve');await b.page.keyboard.press('Escape')
 // The same physical bottle moves from the ground to carrying at the base.
 // Total remains exact; only real storage vs participant breakdown changes.
 await a.page.bringToFront();await a.page.keyboard.press('Escape');await a.page.keyboard.press('i');await a.page.locator('#kitList .line').first().waitFor();await a.page.locator('[data-rail="1"]').click();await a.page.locator('#kit [data-id="'+bottle.id+'"]').waitFor();await a.page.locator('#kit [data-id="'+bottle.id+'"]').click();const n=a.receipts.length;await a.page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>n,'actual physical bottle pickup');assert.equal(a.receipts.at(-1).code,'OK');await a.wait(()=>a.inventory?.items.some(v=>v.id===bottle.id&&v.fluid?.ml===500)&&rootOf(read().store,read().store.items[bottle.id]).owner===ids[0],'same actual bottle in own bag and durable ledger');const got=read();assert.equal(rootOf(got.store,got.store.items[bottle.id]).owner,ids[0]);await a.shot('actual-water-real-bottle-pickup');await a.page.keyboard.press('Escape');await health(a);const after=await expectReserve(a,expectedMl,4);assert.equal(litres(after,'в вещах'),expectedStored-500);assert.equal(litres(after,'у участников здесь'),expectedCarried+500);await a.shot('actual-water-no-double-count')
 // Remote participant contributes only consumption; their carried water was
 // never included. Disconnect/reconnect changes rate/party, not reserve.
 await d.page.goto('about:blank');await a.wait((_,w)=>!w.players[ids[3]].online,'actual remote offline');await expectReserve(a,expectedMl,3);const offlineRate=await rate(a);assert.ok(initialRate-offlineRate>85,JSON.stringify({initialRate,offlineRate}));await a.shot('actual-water-three-active')
 const dd=await open('water-remote-reconnect',ids[3]);await a.wait((_,w)=>w.players[ids[3]].online,'actual remote reconnect');await expectReserve(a,expectedMl,4);const reconnectedRate=await rate(a);assert.ok(reconnectedRate-offlineRate>85);await a.shot('actual-water-four-reconnected')
 await Promise.all([a,b,c,dd].map(x=>x.page.goto('about:blank')));const saved=read();const sample=saved.players[ids[0]].vital.waterSampleTicks;assert.ok(sample>0);await restart();const next=await Promise.all(ids.map((id,i)=>open('water-restored-'+i,id)));const e=next[0];await e.wait((_,w)=>Object.values(w.players).filter(p=>p.online).length===4,'real four after restart');await health(e);await expectReserve(e,expectedMl,4);const restored=read();assert.ok(restored.players[ids[0]].vital.waterSampleTicks>=sample);assert.equal(rootOf(restored.store,restored.store.items[bottle.id]).owner,ids[0]);await e.shot('actual-water-after-restart')
 console.log('ROTLINE_ACTUAL_WATER_BROWSER '+JSON.stringify({nativeHotIslandTemperature:conditions(world).tempC,ml:expectedMl,initialRate,offlineRate,reconnectedRate,party:4,sameBottle:bottle.id,activeSampleBefore:sample,activeSampleAfter:restored.players[ids[0]].vital.waterSampleTicks,actualRestart:true}))
})
