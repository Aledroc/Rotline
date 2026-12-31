import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {cartFixture} from '../tests/cart-service-fixture.ts'
import {playtest} from './playtest.mjs'
import {verify,rootOf} from '../inventory/ledger.ts'
const {world,owner,partner,cart,donor,cargo,tool,fasteners}=cartFixture([randomUUID(),randomUUID()])
await playtest({world,port:5334,production:true},async({open,read,restart})=>{
 const a=await open('cart-owner',owner),b=await open('cart-partner',partner,{large:true})
 const craft=async(view)=>{await view.page.bringToFront();await view.page.keyboard.press('i');await view.page.locator('#kitList .line').first().waitFor();await view.page.locator('[data-rail="3"]').click()}
 const select=async(view,recipe,target)=>{await view.page.locator('#kitList [data-id="'+recipe+'"]').click();await view.page.locator('#kitCraftTarget').selectOption(target.id)}
 await craft(b);await b.page.setViewportSize({width:800,height:600});await select(b,'cartRepair',cart);assert.ok(await b.page.locator('#kitUse').isDisabled());await b.shot('cart-missing-wheel-compact')
 await craft(a);await select(a,'cartDonor',donor);await a.page.locator('#kitUse:enabled').waitFor();await a.shot('cart-donor-recipe')
 let n=a.receipts.length;await a.page.locator('#kitUse').click();await a.wait(()=>a.inventory?.work?.label==='Снять донорское колесо','actual timed donor work')
 await a.wait(()=>a.receipts.length>n,'one actual wheel',16000);assert.equal(a.receipts.at(-1).code,'OK')
 const wheel=a.receipts.at(-1).itemId;assert.equal(read().store.items[wheel].definitionId,'cartpart_01');assert.equal(read().store.items[wheel].durability,82);assert.equal(read().store.items[donor.id],undefined);assert.equal(read().store.items[tool.id].durability,98)
 await b.wait(()=>!b.inventory.items.some(v=>v.id===donor.id),'partner sees same donor consumed')
 await select(a,'cartRepair',cart);await a.page.locator('#kitUse:enabled').waitFor();assert.match(await a.page.locator('#kitDetail').textContent(),/30 → 82%/);await a.shot('cart-repair-recipe')
 n=a.receipts.length;await a.page.locator('#kitUse').click();await a.wait(()=>a.inventory?.work?.label==='Починить тележку','actual timed repair');await a.shot('cart-repair-progress')
 await a.wait(()=>a.receipts.length>n,'completed actual 14s class repair',22000);assert.equal(a.receipts.at(-1).code,'OK');assert.equal(a.receipts.at(-1).itemId,cart.id)
 const saved=read().store;assert.equal(saved.items[cart.id].durability,82);assert.equal(saved.items[cargo.id].parent,cart.id);assert.equal(saved.items[wheel],undefined);assert.equal(saved.items[fasteners.id],undefined);assert.equal(saved.items[tool.id].durability,96);assert.ok(verify(saved))
 await b.wait(()=>b.inventory.items.find(v=>v.id===cart.id)?.durability===82,'peer sees the same repaired cart')
 await a.page.locator('[data-rail="1"]').click();await a.page.locator('#kitNearbyList [data-id="'+cart.id+'"]').click();assert.match(await a.page.locator('#kitDetail').textContent(),/70 кг/);assert.match(await a.page.locator('#kitDetail').textContent(),/92% от исправной/);await a.shot('cart-repaired-inspector')
 n=a.receipts.length;await a.page.locator('#kitUse').click();await a.wait(p=>a.receipts.length>n&&p.carry?.cart&&p.carry.cartCondition===82,'take and roll exact repaired cart');assert.equal(a.receipts.at(-1).code,'OK')
 await a.page.bringToFront();await a.page.keyboard.press('i');await a.page.mouse.move(640,350);await a.page.waitForTimeout(120);await a.shot('cart-world-rolling')
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const restored=await open('cart-owner-restored',owner);await restored.wait(p=>p.carry?.cart&&p.carry.cartCondition===82,'restored cart condition and same owner after restart')
 const s=read().store;assert.equal(rootOf(s,s.items[cart.id]).owner,owner);assert.equal(s.items[cargo.id].parent,cart.id);assert.equal(s.items[cart.id].durability,82);assert.equal(s.items[wheel],undefined);assert.ok(verify(s))
 console.log('Actual two profiles: unavailable without wheel, real donor dismantled into its 82% part, same loaded cart 30→82%, two fasteners and one wheel spent, both profiles agree, carry condition 82 and exact cargo/owner retained after restart.')
})
