import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {personal,refresh} from '../inventory/actors.ts'
import {inside,move,verify,rootOf} from '../inventory/ledger.ts'
import {brakeFixture} from '../tests/van-brake-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),w=district('training',scene)
for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
const p=w.players[ids[0]],q=w.players[ids[1]],s=w.store
w.fixed=true;w.mobs=[];s.items[s.equipment.auto_01].charge=80
const f=brakeFixture(w,scene,ids[0])
Object.assign(p,f.at(.72,1.55));Object.assign(q,f.at(.72,-1.55))
const key=inside(s,s.roots['site/0']).find(v=>v.definitionId==='pocket_02');assert.ok(key);assert.equal(move(s,key,personal(s,ids[0],'pocket')).code,'');refresh(w,ids[0])
await playtest({world:w,port:5384,production:true},async({open,read,restart})=>{
 const a=await open('lock-owner',ids[0]),b=await open('lock-visitor',ids[1]);await a.page.bringToFront()
 async function context(actor,label){await actor.hold();const button=actor.page.locator('#actions button').filter({hasText:label});await button.waitFor();await button.click()}
 await context(a,'Запереть фургон ключом')
 await a.wait((p,w)=>w.vehicleStatus?.locked===true,'locked with authentic key')
 await b.wait((p,w)=>w.vehicleStatus?.locked===true,'second browser sees lock')
 await b.page.bringToFront()
 await b.page.locator('#use').filter({hasText:'Фургон заперт'}).waitFor()
 await b.hold();assert.ok(await b.page.locator('#actions button').filter({hasText:'Отпереть фургон ключом'}).count())
 assert.ok(await b.page.locator('#actions button').filter({hasText:'Отпереть фургон ключом'}).isDisabled())
 await b.shot('01-locked-no-key');await b.page.keyboard.press('Escape')
 await b.page.keyboard.press('v');await b.page.locator('#quickWheel').waitFor();for(const key of ['seat','hood','cargo'])assert.equal(await b.page.locator('#quickWheel [data-quick="'+key+'"]').getAttribute('aria-disabled'),'true');await b.shot('01b-locked-wheel');await b.page.keyboard.press('Escape')
 assert.ok(!b.world.driver)
 await a.page.bringToFront();await a.page.keyboard.press('v');await a.page.locator('#quickWheel [data-quick=seat]').waitFor();assert.equal(await a.page.locator('#quickWheel [data-quick=seat]').getAttribute('aria-disabled'),'false');await a.page.locator('#quickWheel [data-quick=seat]').click();await a.wait((p,w)=>w.vehicleStatus?.lockGeneration===2&&!w.vehicleStatus?.locked,'unlock with E')
 await a.shot('02-key-unlock')
 await context(a,'Запереть фургон ключом');await a.wait((p,w)=>w.vehicleStatus?.lockGeneration===3&&w.vehicleStatus?.locked,'relock')
 await b.page.bringToFront();await context(b,'Разбить стекло');await b.wait((p,w)=>w.vehicleStatus?.windows?.right.condition===0&&w.vehicleStatus?.locked===true,'breaking window alone does not unlock')
 await context(b,'Открыть дверь через повреждённое');await b.wait((p,w)=>w.vehicleStatus?.lockGeneration===4&&!w.vehicleStatus?.locked,'explicit game recovery')
 await b.shot('03-recovered-window')
 await b.page.keyboard.press('e');await b.wait((p,w)=>w.vanPassengers?.[0]===ids[1],'can enter through right front door after explicit recovery')
 await b.page.keyboard.press('z');const driver=b.page.locator('#actions button').filter({hasText:'Водительское'});await driver.waitFor();await driver.click();await b.wait((p,w)=>w.driver===ids[1],'switch to driver from empty cabin')
 await b.page.keyboard.press('e');await b.wait((p,w)=>!w.driver,'exit')
 await a.page.bringToFront();await context(a,'Запереть фургон ключом');await a.wait((p,w)=>w.vehicleStatus?.lockGeneration===5&&w.vehicleStatus?.locked,'last lock')
 const final=read().store;assert.ok(verify(final));assert.equal(rootOf(final,final.items[key.id]).owner,ids[0])
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const c=await open('lock-restart',ids[1]);await c.wait((p,w)=>w.vehicleStatus?.locked===true&&w.vehicleStatus?.lockGeneration===5,'persist locked state')
 assert.equal(read().store.items[key.id].keyOwner,'van');await c.shot('04-persisted')
 console.log('Two actual clients: lock/unlock by same physical key; nonowner blocked; glass damage alone does not unlock, explicit game action unlocks; starts driving, owner relocks; lock generation and key survive restart.')
})
