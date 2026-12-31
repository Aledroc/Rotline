import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {fluid,touch,verify} from '../inventory/ledger.ts'
import {vanFixture} from '../tests/van-fixture.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),other=randomUUID()
world.players[id]=spawnHero(world,'mechanic');world.players[other]=spawnHero(world,'medic');readyActor(world,id);readyActor(world,other)
const f=vanFixture(world,scene,id,other),s=world.store;const fuel=grant(world,id,'garage_07');fuel.fluid=fluid('garage_08',1000);touch(s,fuel);s.van.fuel=3
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
await playtest({world,port:5285},async({open,read,restart})=>{
 const a=await open('van-fuel-driver',id),b=await open('van-fuel-observer',other),page=a.page;await page.bringToFront()
 await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await page.keyboard.press('e');await a.wait((p,w)=>w.driver===id,'real board')
 await page.keyboard.down('d');await a.wait((p,w)=>w.vehicleStatus?.fuelMl===0&&w.sites[1].speed===0&&dist(w.sites[1],f.start)>.2,'actual fuel exhaustion',18000)
 const stop={...a.world.sites[1]};await page.waitForTimeout(300);assert.ok(dist(stop,a.world.sites[1])<.01);await page.keyboard.up('d');await b.wait((p,w)=>w.vehicleStatus?.fuelMl===0&&w.sites[1].speed===0,'observer agrees')
 await a.shot('van-empty');await page.keyboard.press('e');await a.wait((p,w)=>!w.driver,'safe side exit')
 await page.locator('#use').filter({hasText:'Нет топлива'}).waitFor();await page.keyboard.press('e');await page.waitForTimeout(200);assert.equal(a.world.driver,'')
 await page.keyboard.press('i');await a.wait(()=>!!a.inventory,'physical fuel container');await page.locator('#kitList [data-id="'+fuel.id+'"]').click();const n=a.receipts.length;await page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>n,'actual refuel receipt',12000);assert.equal(a.receipts.at(-1).code,'OK');await a.wait(()=>a.world.vehicleStatus.fuelMl===1000,'meter restored');await b.wait((p,w)=>w.vehicleStatus.fuelMl===1000,'shared meter');await page.keyboard.press('Escape')
 await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await page.keyboard.press('e');await a.wait((p,w)=>w.driver===id,'real reboard')
 await page.keyboard.down('a');await a.wait((p,w)=>dist(w.sites[1],stop)>1.5,'actual reverse after physical refill',15000);await page.keyboard.up('a');await a.shot('van-refilled')
 await Promise.all([page,b.page].map(p=>p.goto('about:blank')));await restart();const v=await open('van-fuel-restart',id);await v.wait((p,w)=>!w.driver&&w.sites[1].speed===0,'restored parked van');const final=read();assert.ok(final.store.van.fuel>0&&final.store.van.fuel<1000);assert.equal(final.store.items[fuel.id].fluid,undefined);assert.ok(verify(final.store));assert.equal(v.world.vehicleStatus.fuelMl,Math.ceil(final.store.van.fuel/100)*100)
 console.log('Actual empty van stops under held input, second profile agrees, physical fuel refills from side, no duplicate, movement/restart persisted')
})
