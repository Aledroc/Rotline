import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {vanDoorSeat} from '../worldgen/van-seat-door.ts'
import {inVan,vanCount,vanSeat,passengerSeat,seatRevision} from '../worldgen/van-seats.ts'
import {brakeFixture} from '../tests/van-brake-fixture.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID(),randomUUID()]
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,i===0?'mechanic':i===1?'medic':'scout',i);readyActor(world,id)}
world.fixed=true;world.store.items[world.store.equipment.auto_01].charge=80;world.store.van.fuel=5000;world.mobs=[]
const f=brakeFixture(world,scene,ids[0]),p=world.players[ids[0]],q=world.players[ids[1]],r=world.players[ids[2]]
Object.assign(p,f.at(.72,1.55));Object.assign(q,f.at(.72,-1.55));Object.assign(r,f.at(-1.15,-1.55))
p.profile.look.topColor=0;q.profile.look.topColor=3;r.profile.look.topColor=8
assert.equal(vanDoorSeat(world,p),0);assert.equal(vanDoorSeat(world,q),1);assert.equal(vanDoorSeat(world,r),2)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
await playtest({world,port:5385,production:true},async({open,read,restart})=>{
 const a=await open('driver',ids[0]),b=await open('front',ids[1]),c=await open('rear',ids[2])
 async function enter(actor,label,index){await actor.page.bringToFront();await actor.page.locator('#use').filter({hasText:label}).waitFor();await actor.page.keyboard.press('e');await actor.wait((p,w)=>vanSeat(w,actor.id)===index,'specific door seat '+index)}
 async function choose(actor,label){await actor.page.bringToFront();await actor.page.keyboard.press('z');const button=actor.page.locator('#actions button').filter({hasText:label});await button.waitFor();await button.click()}
 await enter(b,'Сесть пассажиром',1);assert.equal(b.world.driver,'')
 await enter(c,'Заднее',2)
 await enter(a,'Сесть за руль',0)
 await c.wait((p,w)=>vanCount(w)===3,'all three physical seats')
 await a.page.bringToFront();await a.page.mouse.move(640,360);for(let i=0;i<7;i++)await a.page.mouse.wheel(0,-120)
 await a.page.waitForTimeout(250);await a.shot('01-native-passengers')
 await a.page.keyboard.press('q');await a.page.waitForTimeout(200);await a.shot('02-cabin-front-angle');await a.page.keyboard.press('q');await a.page.waitForTimeout(200);await a.shot('02b-opposite-side')
 await b.page.bringToFront();await b.page.keyboard.press('z');await b.page.locator('#actions button').filter({hasText:'Водительское'}).waitFor()
 assert.match(await b.page.locator('#actions button').filter({hasText:'Водительское'}).textContent(),/Предложить обмен/);assert.match(await b.page.locator('#actions button').filter({hasText:'Заднее'}).textContent(),/Предложить обмен/)
 await b.shot('03-seat-occupied');await b.page.keyboard.press('Escape')
 // Move on real terrain, all occupants stay in the hull.
 const start={...a.world.sites[1]}
 await a.page.bringToFront();await a.page.keyboard.down('d')
 await c.wait((p,w)=>distance(w.sites[1],start)>1&&Math.abs(w.sites[1].speed)>1&&distance(p,w.sites[1])<.001,'car carries all occupants',12000)
 await a.page.keyboard.up('d');await b.wait((_,w)=>Math.abs(w.sites[1].speed)<.05,'stop')
 await c.page.bringToFront();await c.page.keyboard.press('e');await c.wait((p,w)=>!inVan(w,ids[2]),'rear exit')
 assert.equal(vanDoorSeat(c.world,c.me),2)
 await b.page.bringToFront();await b.page.keyboard.press('i');await b.page.locator('#kit .holdings').waitFor();await b.page.mouse.move(640,525)
 await choose(b,'Заднее');assert.ok(await b.page.locator('#kit .holdings').isVisible());await b.wait((p,w)=>passengerSeat(w,ids[1])===2,'front to rear by Z');await b.shot('04-rear-switched')
 // Driver uses now free front-right seat. Rear passenger can take driver role.
 await choose(a,'Переднее правое');await a.wait((p,w)=>!w.driver&&vanSeat(w,ids[0])===1,'driver frees controls')
 await choose(b,'Водительское');await b.wait((p,w)=>w.driver===ids[1]&&vanSeat(w,ids[1])===0,'passenger now drives')
 await b.shot('05-driver-changed')
 assert.equal(vanCount(read()),2)
 const parked={...b.world.sites[1]},rev=seatRevision(b.world)
 await Promise.all([a.page,b.page,c.page].map(page=>page.goto('about:blank')));await restart()
 const d=await open('after-restart',ids[1]);await d.wait((p,w)=>!w.driver&&vanCount(w)===0&&w.sites[1].speed===0,'restart releases exact seats')
 assert.ok(distance(read().sites[1],parked)<.01);assert.ok(seatRevision(read())>=rev)
 console.log('Actual Chromium: physical side/door assignment including before driver, three occupants, native glazed silhouettes, occupied seats require explicit consent, actual drive, rear-side exit, Z swaps to empty seats and new driver, restart safely releases all.')
})
