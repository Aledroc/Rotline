import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {carFits} from '../worldgen/scene.ts'
import {inShape,orientedBox} from '../worldgen/shape.ts'
import {advanceVan,normalizeYaw} from '../worldgen/van-dynamics.ts'
import {readyActor} from '../inventory/state.ts'
import {vanFixture} from '../tests/van-fixture.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),other=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic'),q=world.players[other]=spawnHero(world,'medic')
readyActor(world,id);readyActor(world,other)
const f=vanFixture(world,scene,id,other)
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const fits=v=>carFits(scene,v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)})
const same=(a,b)=>d(a,b)<.01&&Math.abs(normalizeYaw(a.yaw-b.yaw))<.01
// A streaming pause also gives speed=0. Check the real geometry without the
// tile gate: a valid physical forward microstep must itself be obstructed.
const wallAt=v=>{
 const probe=advanceVan(v,{x:1,y:1},(_from,to)=>fits(to)?{level:0}:undefined)
 return probe.speed===0&&d(probe,v)<.12
}
await playtest({world,port:5276},async({open,read,restart})=>{
 const a=await open('van-drive',id),b=await open('van-watch',other),page=a.page
 await page.bringToFront()
 await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor()
 await page.keyboard.press('e')
 await a.wait((p,w)=>w.driver===id,'server boarding')
 await b.wait((p,w)=>w.driver===id,'second client sees driver')
 assert.equal(a.world.sites[1].yaw,0)
 await page.keyboard.down('d')
 await a.wait((p,w)=>w.sites[1].yaw>.35&&w.sites[1].speed>1&&d(w.sites[1],f.start)>1,'true turn, not sliding',12000)
 const turn={...a.world.sites[1]}
 assert.ok(fits(turn));await b.wait((p,w)=>w.sites[1].yaw>.3,'observer receives real yaw')
 await a.shot('van-authoritative-turn')
 await a.wait((p,w)=>{const v=w.sites[1];assert.ok(fits(v),'every visible pose fits real geometry');return v.speed===0&&d(v,turn)>.2&&wallAt(v)},'real wall blocks swept car hull, not tile wait',18000)
 const blocked={...a.world.sites[1]}
 await page.waitForTimeout(350)
 assert.ok(same(a.world.sites[1],blocked)&&a.world.sites[1].speed===0,'held input remains blocked by geometry')
 await page.keyboard.up('d')
 assert.ok(fits(blocked));assert.ok(wallAt(blocked))
 console.log('Actual geometry stop',JSON.stringify({blocked,idealFixture:f.blocked,difference:d(blocked,f.blocked)}))
 await b.wait((p,w)=>same(w.sites[1],blocked)&&w.sites[1].speed===0,'observer agrees on blocked pose')
 await a.shot('van-authoritative-blocked')
 // A single real E operation parks and exits on a verified side.
 await page.keyboard.press('e')
 await a.wait((p,w)=>!w.driver,'safe exit')
 const parked={...a.world.sites[1]}
 assert.equal(parked.speed,0);assert.ok(same(parked,blocked))
 assert.ok(!inShape(a.me,orientedBox(parked,{x:Math.cos(parked.yaw),y:Math.sin(parked.yaw)},2.4,1.04)))
 await b.wait((p,w)=>!w.driver&&same(w.sites[1],parked),'remote exit')
 await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor()
 await page.keyboard.press('e')
 await a.wait((p,w)=>w.driver===id,'reboard')
 await page.keyboard.down('a')
 await a.wait((p,w)=>w.sites[1].speed<-.5&&d(w.sites[1],parked)>.1,'reverse away from wall',12000)
 await b.wait((p,w)=>w.sites[1].speed<0,'remote reverse')
 // Close the actual active browser with input held; server releases seat and
 // parks, preserving final actual pose. No injected state or teleport.
 await page.close()
 await b.wait((p,w)=>!w.driver&&w.sites[1].speed===0,'disconnect parked',10000)
 const last={...b.world.sites[1]},reconnected=await open('van-reconnect',id)
 await reconnected.wait((p,w)=>!w.driver&&w.sites[1].speed===0,'reconnect does not accelerate or reboard')
 assert.ok(same(reconnected.world.sites[1],last))
 assert.ok(d(reconnected.me,last)<4,'driver remains by actual parking spot')
 await reconnected.page.close();await b.page.close();await restart()
 const back=await open('van-restart',id)
 await back.wait((p,w)=>!w.driver&&w.sites[1].speed===0,'restored parked van')
 assert.ok(same(back.world.sites[1],last));assert.ok(fits(last));assert.ok(same(read().sites[1],last))
 await back.shot('van-authoritative-restored')
 console.log('Actual two-client drive, steering/yaw, physical wall, reverse, exit, reconnect and restart')
})
