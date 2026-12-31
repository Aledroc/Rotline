import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {vanExitPoint} from '../worldgen/van-control.ts'
import {inVan,vanCount,passengerSeat} from '../worldgen/van-seats.ts'
import {inShape,orientedBox} from '../worldgen/shape.ts'
import {vanFixture} from '../tests/van-fixture.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)}
vanFixture(world,scene,ids[0],ids[1]);world.store.van.fuel=5000
const passengerStart=vanExitPoint(world,ids[1]);assert.ok(passengerStart);Object.assign(world.players[ids[1]],passengerStart)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
await playtest({world,port:5285},async({open,read,restart})=>{
 const a=await open('driver',ids[0]),b=await open('passenger',ids[1])
 await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e')
 await b.wait((_,w)=>w.driver===ids[0],'single driver')
 await b.page.bringToFront();await b.page.locator('#use').filter({hasText:'Сесть пассажиром'}).waitFor();await b.page.keyboard.press('e')
 await a.wait((_,w)=>passengerSeat(w,ids[1])===1,'remote sees seat');await b.wait((_,w)=>vanCount(w)===2,'second seat confirmed')
 await b.shot('van-passenger-seated');const start={...b.world.sites[1]}
 await a.page.bringToFront();await a.page.keyboard.down('d')
 await b.wait((p,w)=>distance(w.sites[1],start)>1&&Math.abs(w.sites[1].speed)>1&&distance(p,w.sites[1])<.001,'actual passenger moves with hull',12000)
 assert.equal(b.world.driver,ids[0]);assert.equal(passengerSeat(b.world,ids[1]),1);await b.shot('van-passenger-moving')
 await a.page.keyboard.up('d');await b.wait((_,w)=>Math.abs(w.sites[1].speed)<.05,'vehicle stopped')
 await b.page.bringToFront();await b.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await b.page.keyboard.press('e')
 await b.wait((p,w)=>!inVan(w,ids[1]),'safe passenger exit');assert.equal(b.world.driver,ids[0]);const parked=b.world.sites[1]
 assert.ok(!inShape(b.me,orientedBox(parked,{x:Math.cos(parked.yaw),y:Math.sin(parked.yaw)},2.4,1.04)))
 await b.shot('van-passenger-exited')
 await b.page.locator('#use').filter({hasText:'Сесть пассажиром'}).waitFor();await b.page.keyboard.press('e');await b.wait((_,w)=>passengerSeat(w,ids[1])===1,'reboard')
 await a.wait((_,w)=>vanCount(w)===2,'both seats committed')
 await restart();await a.wait((p,w)=>!w.driver&&vanCount(w)===0&&w.sites[1].speed===0,'restart releases seats',25000);await b.wait((p,w)=>!inVan(w,ids[1])&&w.sites[1].speed===0,'second profile restored',25000)
 await a.page.locator('#task').waitFor();await b.page.locator('#task').waitFor();assert.equal(vanCount(read()),0);assert.ok(distance(read().sites[1],parked)<.01)
 console.log('Actual Chromium: two profiles share one genuine van, passenger carried by the physical hull, exit outside box, reboard, restart clears both seats and preserves parked van')
})
