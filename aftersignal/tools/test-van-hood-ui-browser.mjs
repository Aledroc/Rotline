import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,visible,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {vanFixture} from '../tests/van-fixture.ts'
import {canOpenVanWorkshop} from '../inventory/van-workshop-view.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),w=district('training',scene)
for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
const p=w.players[ids[0]],q=w.players[ids[1]],s=w.store,f=vanFixture(w,scene,...ids),van=w.sites[1]
Object.assign(p,{x:f.start.x+2.85,y:f.start.y});Object.assign(q,{x:f.start.x,y:f.start.y+1.52})
assert.ok(clear(w,p)&&visible(w,p,van,false)&&canOpenVanWorkshop(w,ids[0]))
assert.ok(!canOpenVanWorkshop(w,ids[1]))
const old=s.items[s.equipment.auto_04];old.durability=9;s.items[s.equipment.auto_01].charge=78;s.items[s.equipment.auto_05].durability=64
if(!p.bag.tools_04)grant(w,ids[0],'tools_04')
const meter=grant(w,ids[0],'tools_16'),spare=grant(w,ids[0],'auto_04');spare.durability=89;refresh(w,ids[0]);assert.equal(rootOf(s,spare).owner,ids[0])
await playtest({world:w,port:5383,production:true},async({open,read,restart})=>{
 const a=await open('hood-test',ids[0]),b=await open('hood-side',ids[1]);await b.page.bringToFront();for(let n=0;n<7;n++)await b.page.mouse.wheel(0,-100);await b.page.waitForTimeout(120);await b.shot('hood-peer-closed-before');await a.page.bringToFront()
 await a.page.locator('#use').filter({hasText:'Осмотреть капот'}).waitFor()
 await a.page.keyboard.press('e');await a.page.locator('#vanWorkshop .part-row').first().waitFor()
 await a.wait((_,state)=>state.vehicleStatus?.hoodOpen&&state.vehicleStatus.hoodGeneration===1,'actual shared hood revision1');await b.wait((_,state)=>state.vehicleStatus?.hoodOpen&&state.vehicleStatus.hoodGeneration===1,'peer sees real hood open')
 await b.page.bringToFront();await b.shot('hood-peer-open');await b.page.keyboard.press('q');await b.page.waitForTimeout(120);await b.shot('hood-peer-open-opposite');await a.page.bringToFront()
 const panel=a.page.locator('#vanWorkshop');assert.equal(await panel.locator('[data-part="auto_04"] .reading').textContent(),'9%')
 assert.equal(await panel.locator('[data-part="auto_05"] .reading').textContent(),'64%');assert.equal(await panel.locator('[data-part="wheel-fl"] .reading').textContent(),'100%')
 assert.ok(!a.inventory.items.some(v=>v.id===old.id));assert.ok(!b.inventory?.workshop)
 assert.equal(await panel.locator('.part-group').count(),4)
 assert.equal(await panel.locator('[data-marker]').count(),23)
 assert.equal(await panel.locator('[data-part]').count(),23)
 assert.equal(await panel.locator('[data-part="auto_04"] .part-status').textContent(),'Критично')
 await panel.locator('[data-marker="auto_04"]').click()
 assert.equal(await panel.locator('[data-part="auto_04"]').getAttribute('aria-pressed'),'true')
 assert.match(await panel.locator('.node-title').textContent(),/9%/)
 assert.equal(await panel.locator('[data-marker="auto_04"]').getAttribute('aria-pressed'),'true')
 await a.shot('01-hood-damaged')
 await panel.locator('[data-part="glass-left"]').click();assert.equal(await panel.locator('[data-marker="glass-left"]').getAttribute('aria-pressed'),'true')
 assert.match(await panel.locator('.node-title').textContent(),/стекло/i)
 assert.equal(await panel.locator('.vehicle-commands button').count(),0)
 await panel.locator('[data-part="auto_04"]').click({button:'right'})
 assert.equal(await panel.locator('[data-marker="auto_04"]').getAttribute('aria-pressed'),'true')
 assert.ok(await a.page.evaluate(()=>document.activeElement?.closest('.vehicle-commands')!==null))
 
 await panel.locator('button').filter({hasText:'Замер мультиметром'}).click();await a.wait(p=>p.notice?.text.includes('Стартер: ресурс 9%'),'real measurement',12000)
 await panel.locator('.observation').filter({hasText:'9%'}).waitFor();await a.shot('02-hood-measured')
 const count=a.receipts.length;await panel.locator('[data-replacement="'+spare.id+'"]').click()
 await a.wait(()=>a.receipts.length>count&&read().store.equipment.auto_04===spare.id,'actual part replacement',27000);assert.equal(a.receipts.at(-1).code,'OK')
 await panel.locator('[data-part="auto_04"] .reading').filter({hasText:'89%'}).waitFor()
 assert.ok(verify(read().store));assert.equal(read().store.roots[read().store.items[old.id].parent].kind,'ground')
 await a.shot('03-hood-repaired')
 await a.page.setViewportSize({width:800,height:600})
 // Select the fluid from the technical plan to prove list scroll follows the selection.
 await panel.locator('[data-marker="garage_11"]').click()
 assert.equal(await panel.locator('[data-part="garage_11"]').getAttribute('aria-pressed'),'true')
 assert.match(await panel.locator('.node-title').textContent(),/Охлаждающая жидкость/)
 assert.ok(await panel.locator('.part-list').evaluate(node=>node.scrollTop>0))
 const rect=await panel.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=801&&rect.y+rect.height<=601&&rect.width<=535)
 const details=await panel.locator('.vehicle-detail').boundingBox();assert.ok(details.y+details.height<=600)
 await panel.locator('[data-part="garage_11"]').focus();await a.page.keyboard.press('ArrowUp');await a.page.keyboard.press('Enter')
 assert.equal(await panel.locator('[data-marker="garage_10"]').getAttribute('aria-pressed'),'true')
 await a.shot('04-hood-compact')
 
 await a.page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});assert.ok(a.world.vehicleStatus.hoodOpen,'closing the GUI does not silently close a shared physical hood')
 await a.page.keyboard.press('v');const wheel=a.page.locator('#quickWheel');await wheel.waitFor();const close=wheel.locator('[data-quick="hood-close"][aria-disabled="false"]');await close.waitFor();await a.shot('hood-v-real-close');await close.click()
 await a.wait((_,state)=>!state.vehicleStatus?.hoodOpen&&state.vehicleStatus.hoodGeneration===2,'native V close generation2');await b.wait((_,state)=>!state.vehicleStatus?.hoodOpen&&state.vehicleStatus.hoodGeneration===2,'peer sees real closed hood');await b.page.bringToFront();await b.shot('hood-peer-closed-opposite')
 await a.page.bringToFront();await a.page.keyboard.press('e');await panel.locator('.part-row').first().waitFor();await a.wait((_,state)=>state.vehicleStatus?.hoodOpen&&state.vehicleStatus.hoodGeneration===3&&read().store.van.hoodOpen,'reopened actual hood checkpoint');await a.page.keyboard.press('Escape');await panel.waitFor({state:'hidden'})
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const c=await open('hood-restored-nose',ids[0]),d=await open('hood-restored-side',ids[1]);await c.wait((_,state)=>state.vehicleStatus?.hoodOpen&&state.vehicleStatus.hoodGeneration===3,'restart preserves actual shared parked hood');await d.wait((_,state)=>state.vehicleStatus?.hoodOpen&&state.vehicleStatus.hoodGeneration===3,'restored peer sees same open hood');await d.page.bringToFront();for(let n=0;n<7;n++)await d.page.mouse.wheel(0,-100);await d.shot('hood-peer-restored-open')
 await d.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await d.page.keyboard.press('e');await d.wait((_,state)=>state.driver===ids[1]&&!state.vehicleStatus?.hoodOpen&&state.vehicleStatus.hoodGeneration===4,'side E board auto closes real hood');await c.wait((_,state)=>state.driver===ids[1]&&!state.vehicleStatus?.hoodOpen,'other peer sees actual driver and closed hood');await d.shot('hood-peer-board-closed')
 console.log('Actual shared hood revisions 1 open →2 native V close →3 reopen and real restart →4 boarding auto close; 2 peers before and after see same physical open/closed bonnet. Existing 23-node compact workshop, actual meter/spare and original 9→89% starter swap preserved, old part physically dropped and saved. Native UI 800×600.')
})
