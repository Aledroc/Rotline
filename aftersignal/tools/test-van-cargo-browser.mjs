import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {brakeFixture} from '../tests/van-brake-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),w=district('training',scene)
for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
const p=w.players[ids[0]],q=w.players[ids[1]],s=w.store
s.items[s.equipment.auto_01].charge=80;w.fixed=true;w.mobs=[]
const f=brakeFixture(w,scene,ids[0]);Object.assign(w.sites[1],f.at(8),{yaw:f.yaw,speed:0});Object.assign(p,f.at(5.12));Object.assign(q,f.at(8,1.55))
const cargo=grant(w,ids[0],'salvage_11');refresh(w,ids[0]);assert.equal(rootOf(s,cargo).owner,ids[0])
await playtest({world:w,port:5374,production:true},async({open,read,restart})=>{
 const a=await open('cargo-rear',ids[0]),b=await open('cargo-driver',ids[1])
 await a.page.bringToFront()
 const kit=a.page.locator('#kit')
 async function rearOpen(){
  await a.page.keyboard.press('e');await kit.waitFor()
  await a.wait(()=>a.inventory?.contacts.some(c=>c.id==='van/trunk'),'rear contact only')
  assert.ok(!a.inventory.contacts.some(c=>c.id==='van/glove'))
  await kit.locator('[data-search="van/trunk"]').click()
  await a.wait((p,w)=>w.vehicleStatus?.cargoOpen&&a.inventory?.roots.some(r=>r.id==='van/trunk'),'actual finite opened trunk')
 }
 await rearOpen()
 const item=kit.locator('#kitList [data-id="'+cargo.id+'"]')
 await item.dragTo(kit.locator('#kitNearbyTabs [data-container="van/trunk"]'))
 await a.wait(()=>read().store.items[cargo.id]?.parent==='van/trunk','deposited actual ID by dragging')
 const content=read().store.roots['van/trunk'].contents.slice();assert.ok(content.includes(cargo.id))
 await a.shot('01-rear-inventory')
 await a.page.keyboard.press('Escape');await kit.waitFor({state:'hidden'})
 await a.wait((p,w)=>w.vehicleStatus?.cargoOpen,'open rear doors remain in world')
 await a.page.mouse.move(640,375);for(let i=0;i<7;i++)await a.page.mouse.wheel(0,-120)
 await a.page.waitForTimeout(200);await a.shot('02-rear-doors-open')
 for(let i=0;i<3;i++){await a.page.keyboard.press('q');await a.page.waitForTimeout(120)}
 await a.shot('03-rear-doors-open-camera')
 await a.hold();const close=a.page.locator('#actions button').filter({hasText:'Закрыть багажник'});await close.waitFor();await close.click()
 await a.wait((p,w)=>!w.vehicleStatus?.cargoOpen,'manual physical closing');await a.shot('04-rear-doors-closed')
 await a.page.keyboard.press('q');await rearOpen();assert.deepEqual(read().store.roots['van/trunk'].contents,content)
 await b.page.bringToFront();await b.page.keyboard.press('v');await b.page.locator('#quickWheel').waitFor()
 const sideMenu=b.page.locator('#quickWheel [data-quick="cargo"][aria-disabled="false"]');await sideMenu.waitFor()
 assert.match((await sideMenu.textContent())+' '+(await sideMenu.getAttribute('aria-label')),/Бардачок/)
 await sideMenu.click();await b.page.locator('#kit').waitFor()
 await b.wait(()=>b.inventory?.contacts.some(c=>c.id==='van/glove'),'cabin side has separate glove compartment')
 assert.ok(!b.inventory.roots.some(r=>r.id==='van/trunk')&&!b.inventory.contacts.some(c=>c.id==='van/trunk'));await b.shot('05-side-only-glove')
 await b.page.keyboard.press('Escape');await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver===ids[1]&&!w.vehicleStatus?.cargoOpen,'boarding physically closes rear doors')
 await a.wait((p,w)=>!w.vehicleStatus?.cargoOpen&&!a.inventory?.roots.some(r=>r.id==='van/trunk'),'rear inventory withdrawn while another player boards')
 const start={...b.world.sites[1]}
 await b.page.keyboard.down('d');await b.wait((p,w)=>Math.hypot(w.sites[1].x-start.x,w.sites[1].y-start.y)>1.5,'actual van driving');await b.page.keyboard.up('d')
 await b.wait((p,w)=>w.sites[1].speed===0,'vehicle at rest');await b.page.keyboard.press('e');await b.wait((p,w)=>!w.driver,'exit')
 await Promise.all([a.page,b.page].map(x=>x.goto('about:blank')));await restart()
 const c=await open('cargo-restart',ids[1]);await c.wait((p,w)=>!w.driver&&!w.vehicleStatus?.cargoOpen,'restored parked state')
 const final=read();assert.equal(final.store.items[cargo.id].parent,'van/trunk');assert.deepEqual(final.store.roots['van/trunk'].contents,content);assert.ok(final.store.roots['van/trunk'].opened&&!final.store.roots['van/trunk'].open);assert.ok(verify(final.store))
 console.log('Real rear contact, actual trunk storage drag, native open doors across angles, manual closure, no side access to trunk, another driver closes it and no stock reroll after restart.')
})
