import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {quickWheelFixture} from '../tests/quick-wheel-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const {world,station,owner,partner,can,drink}=quickWheelFixture([randomUUID(),randomUUID()])
await playtest({world,port:5331,production:true},async({open,read})=>{
 const a=await open('quick-wheel-owner',owner),b=await open('quick-wheel-partner',partner,{large:true})
 await b.page.setViewportSize({width:800,height:600})
 const show=async(view)=>{await view.page.bringToFront();await view.page.keyboard.press('v');await view.page.locator('#quickWheel').waitFor()}
 const choice=(view,id)=>view.page.locator('#quickWheel [data-quick="'+id+'"]')
 await show(a)
 await a.page.locator('[data-quick="refuel"][aria-disabled="false"]').waitFor()
 await a.shot('wheel-vehicle-normal')
 assert.equal(read().store.items[drink.id].fluid.ml,500);assert.equal(read().store.van.fuel,10000)
 const n=a.receipts.length
 await choice(a,'refuel').click();await a.wait(()=>a.receipts.length>n&&a.world.vehicleStatus.fuelMl===11000,'exact physical canister refill')
 assert.equal(a.receipts.at(-1).code,'OK')
 assert.equal(read().store.van.fuel,11000);assert.equal(read().store.items[can.id].fluid.ml,500);assert.equal(read().store.items[drink.id].fluid.ml,500)
 await b.wait((p,w)=>w.vehicleStatus.fuelMl===11000,'peer sees actual tank')
 await show(b);await choice(b,'station').hover();await b.page.locator('[data-quick="station"][aria-disabled="false"]').waitFor()
 assert.equal(await choice(b,'refuel').getAttribute('aria-disabled'),'true')
 const bounds=await b.page.locator('.quick-wheel-shell').boundingBox();assert.ok(bounds&&bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=800&&bounds.y+bounds.height<=600)
 await b.shot('wheel-vehicle-compact-station')
 await choice(b,'station').click();await b.wait((p,w)=>!p.job&&w.vehicleStatus.fuelMl===16000&&w.geo.changes[station.id].fuel.petrol===3000,'real station finite stock transferred')
 await a.wait((p,w)=>w.vehicleStatus.fuelMl===16000,'peer station result')
 assert.equal(read().store.van.fuel,16000);assert.equal(read().store.items[can.id].fluid.ml,500)
 // Primarily E is pump inspection here; explicit wheel selection uses same
 // native seat operation rather than silently auto-targeting the pump.
 await show(a);await a.page.locator('[data-quick="seat"][aria-disabled="false"]').waitFor()
 await a.page.keyboard.press('Home');assert.equal(await choice(a,'seat').getAttribute('aria-current'),'true');await a.page.keyboard.press('Enter');await a.wait((p,w)=>w.vanPassengers?.[0]===owner,'keyboard real right passenger entry')
 await a.page.keyboard.press('z');const driver=a.page.locator('#actions button').filter({hasText:'Водительское'});await driver.waitFor();await driver.click();await a.wait((p,w)=>w.driver===owner,'switch to empty driver seat')
 await show(a);await a.shot('wheel-vehicle-seated')
 await choice(a,'seat').click();await a.wait((p,w)=>!w.driver,'real exit')
 await show(a);await a.page.keyboard.press('Escape');await a.page.locator('#quickWheel').waitFor({state:'hidden'})
 await show(a);await a.page.keyboard.press('v');await a.page.locator('#quickWheel').waitFor({state:'hidden'})
 assert.equal(read().store.items[drink.id].fluid.ml,500);assert.equal(read().store.items[can.id].fluid.ml,500);assert.ok(verify(read().store))
 console.log('Real Chromium V: exact canister 1500→500ml, tank 10→11L; second profile station 8→3L and tank 11→16L, actual keyboard seat and exit, Escape/V closes without consuming drink; compact 800x600 fits.')
})
