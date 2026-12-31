import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {fridgeFixture} from '../tests/refrigerator-fixture.ts'
import {coldPowerRoot} from '../inventory/refrigerator.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{world,fridge,root,block,food,control,owner,partner}=fridgeFixture(ids)
root.cold=0
await playtest({world,port:5321,production:true},async({open,read,restart})=>{
 const a=await open('home-fridge-owner',owner),b=await open('home-fridge-partner',partner)
 await b.page.bringToFront();await b.page.keyboard.press('i');await b.page.locator('#kitList .line').first().waitFor()
 await b.page.locator('[data-rail="1"]').click()
 const explore=b.page.locator('[data-search="'+fridge.id+'"]').filter({hasText:'Осмотреть'}).first()
 let n=b.receipts.length;await explore.click();await b.wait(()=>b.receipts.length>n&&b.inventory.roots.some(r=>r.id===root.id&&r.open),'original fridge opened')
 await b.page.locator('[data-rail="0"]').click();await b.page.locator('#kit [data-id="'+food.id+'"]').click()
 await b.page.locator('#kitDest').selectOption(root.id);const put=b.page.locator('#kitDetail button').filter({hasText:/^Перенести$/})
 n=b.receipts.length;await put.click();await b.wait(()=>b.receipts.length>n&&read().store.items[food.id].parent===root.id,'physical portion stored in ordinary refrigerator')
 assert.equal(b.receipts.at(-1).code,'OK');await b.page.keyboard.press('Escape')
 const choose=async(view,label)=>{
  await view.page.bringToFront();await view.hold();const button=view.page.locator('#actions button').filter({hasText:label})
  await button.waitFor();assert.equal(await button.isDisabled(),false);await view.shot('fridge-'+(label.startsWith('Подключить')?'install-menu':label.startsWith('Включить')?'switch-menu':label.startsWith('Снять')?'remove-menu':'stop-menu'));await button.click()
 }
 await choose(a,'Подключить резервный блок')
 await a.wait((p,w)=>!p.job&&!!w.geo.changes[fridge.id]?.coldPower&&!w.geo.changes[fridge.id].coldPower.on,'same physical block mounted')
 assert.equal(read().store.items[block.id].parent,coldPowerRoot(fridge.id))
 await choose(a,'Включить холодильник')
 await b.wait((p,w)=>w.geo.changes[fridge.id]?.coldPower?.on,'partner sees local cooling')
 await a.wait(()=>{const s=read().store;return s.items[food.id].tempC===4&&s.items[control.id].tempC===20&&s.items[block.id].charge<9.9},'actual cooled food and finite charge',15000)
 assert.equal(a.world.power,false);const before=read().store.items[block.id].charge;assert.ok(before>0&&before<10)
 await a.shot('fridge-house-powered')
 await b.page.bringToFront();await b.page.keyboard.press('i');await b.page.locator('[data-rail="1"]').click();await b.page.locator('#kit [data-id="'+food.id+'"]').click();await b.shot('fridge-stored-food')
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const restored=await open('home-fridge-restored',owner)
 await restored.wait((p,w)=>w.geo.changes[fridge.id]?.coldPower?.on,'powered device persists restart')
 const s=read().store;assert.equal(s.items[block.id].parent,coldPowerRoot(fridge.id));assert.ok(s.items[block.id].charge<=before+.01);assert.equal(s.items[food.id].parent,root.id);assert.equal(s.items[food.id].tempC,4)
 await choose(restored,'Выключить холодильник');await restored.wait((p,w)=>!p.job&&!w.geo.changes[fridge.id]?.coldPower?.on,'device stopped')
 await choose(restored,'Снять резервный блок');await restored.wait((p,w)=>!p.job&&!w.geo.changes[fridge.id]?.coldPower,'same installed block removed')
 const last=read().store;assert.ok(last.items[block.id].charge>0&&last.items[block.id].charge<10);assert.equal(last.roots[last.items[block.id].parent].kind,'ground');assert.equal(last.items[food.id].parent,root.id);assert.ok(verify(last))
 await restored.shot('fridge-block-reclaimed')
 console.log('Actual Vaduz household: 2 profiles transferred same food into original fridge, mounted existing finite battery, 4°C vs room 20°C, shared power state, charge and food persisted across restart, same block removed without recharge.')
})
