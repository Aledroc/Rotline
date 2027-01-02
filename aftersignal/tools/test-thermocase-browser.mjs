import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {thermocaseFixture} from '../tests/thermocase-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,holder,observer,box,ice,sample}=thermocaseFixture(ids,4),physical=box.contents.slice()
const close=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,JSON.stringify({a,b,tol}))
await playtest({world,production:true,port:5505},async({open,read,restart})=>{
 const [a,b]=await Promise.all([open('case-holder',holder),open('case-observer',observer)])
 const page=a.page,kb=page.keyboard
 const snapshot=()=>{const saved=read(),s=saved.store,c=s.items[box.id],i=s.items[ice.id],v=s.items[sample.id];assert(c&&i&&v&&c.contents.length===physical.length&&physical.every(id=>c.contents.includes(id))&&i.parent===box.id&&v.parent===box.id&&v.born===sample.born&&verify(s));return {tick:saved.t,latch:c.cooled,sealed:!!c.sealed,charge:i.charge,warm:v.warm,aged:v.aged,temp:v.tempC}}
 const select=async()=>{
  await page.bringToFront();const kit=page.locator('#kit');if(!await kit.isVisible())await kb.press('i');await kit.waitFor({state:'visible'})
  await page.locator('[data-rail="0"]').click()
  const row=page.locator('#kit [data-id='+JSON.stringify(box.id)+']').first();await row.waitFor();await row.click()
  return page.locator('#kitUse')
 }
 const latch=async(sealed)=>{
  const button=await select();await button.waitFor();assert(!await button.isDisabled())
  assert.match(await button.textContent(),sealed?/Защёлкнуть кейс/:/Открыть кейс/)
  const n=a.receipts.length;await button.click()
  await a.wait(()=>a.receipts.length>n&&a.receipts.at(-1).code==='OK'&&!a.inventory?.work&&snapshot().sealed===sealed,'actual committed same physical latch action')
  const s=snapshot();assert(Number.isSafeInteger(s.latch)&&s.latch<=s.tick);return s
 }
 const initial=snapshot();assert.equal(initial.sealed,false);close(initial.charge,4)
 await select();await a.shot('actual-case-initial-open')
 const first=await latch(true);close(first.charge,initial.charge);await a.shot('actual-case-sealed')
 await a.wait((_,w)=>w.t>=first.latch+45,'real sealed elapsed')
 const opened=await latch(false);close(first.charge-opened.charge,(opened.latch-first.latch)/180);close(opened.warm-first.warm,(opened.aged-first.aged)*.2);await a.shot('actual-case-opened')
 // A genuine interrupted latch does not advance the committed timestamp.
 const button=await select(),n=a.receipts.length;await button.click();await a.wait(()=>!!a.inventory?.work,'actual active latch work');await kb.press('Escape')
 await a.wait(()=>a.receipts.length>n&&a.receipts.at(-1).code==='INTERRUPTED'&&!a.inventory?.work,'actual interrupted latch receipt')
 const cancelled=snapshot();assert(!cancelled.sealed&&cancelled.latch===opened.latch);close(cancelled.charge,opened.charge)
 await a.wait((_,w)=>w.t>=opened.latch+80,'real unsealed elapsed')
 const resealed=await latch(true);close(resealed.charge,opened.charge);close(resealed.warm-opened.warm,resealed.aged-opened.aged);await a.shot('actual-case-resealed-no-open-drain')
 await a.wait((_,w)=>w.t>=resealed.latch+45,'real sealed elapsed again')
 const second=await latch(false);close(resealed.charge-second.charge,(second.latch-resealed.latch)/180);close(second.warm-resealed.warm,(second.aged-resealed.aged)*.2);assert(second.charge<resealed.charge&&second.charge>0);await a.shot('actual-case-opened-after-real-consumption')
 // Actual other player may open their own UI but never the private case.
 await b.page.bringToFront();await b.page.keyboard.press('i');await b.wait(()=>!!b.inventory?.items,'observer actual inventory')
 assert(!b.inventory.items.some(v=>[box.id,ice.id,sample.id].includes(v.id)));await b.page.keyboard.press('Escape')
 const final=await latch(true);close(final.charge,second.charge)
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const restored=await open('case-holder-restarted',holder);await restored.page.keyboard.press('i');await restored.wait(()=>restored.inventory?.items.some(v=>v.id===box.id&&v.sealed),'actual restarted same sealed case')
 const saved=snapshot();assert(saved.sealed&&saved.charge<=final.charge+1e-6&&saved.charge>final.charge-.5&&saved.warm>=final.warm&&saved.latch>=final.latch);await restored.page.locator('#kit [data-id='+JSON.stringify(box.id)+']').first().click();await restored.shot('actual-case-restart-same-instance')
 console.log('ROTLINE_ACTUAL_CASE_BROWSER '+JSON.stringify({case:box.id,ice:ice.id,lot:sample.id,firstSealedTicks:opened.latch-first.latch,openTicks:resealed.latch-opened.latch,secondSealedTicks:second.latch-resealed.latch,initialCharge:initial.charge,chargeAfterFirst:opened.charge,chargeAtReseal:resealed.charge,chargeAfterSecond:second.charge,chargeRestart:saved.charge,originalBorn:sample.born,warmBeforeOpen:opened.warm,warmAtReseal:resealed.warm,cancelled:true,peerPrivate:true,restart:true,sameIds:true,profiles:3}))
})
