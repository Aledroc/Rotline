import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {carFits,traversable} from '../worldgen/scene.ts'
import {findRoute} from '../worldgen/route.ts'
import {initialize} from '../inventory/state.ts'
import {ground,rollDrops} from '../inventory/actors.ts'
import {issue,rootOf,verify} from '../inventory/ledger.ts'
import {inVan,passengerSeat,vanCount} from '../worldgen/van-seats.ts'
import {playtest} from './playtest.mjs'

/** A short joined gameplay loop, not a replay of every unit/mechanic test.
 * Start with no saved actors. A plausible real van parking spot and physical
 * salvage stock exist in a disposable training world. Both modern profiles
 * are created by the actual game entry; all further changes use UI/keys. */
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[];world.fixed=true
const parking={x:900,y:910,level:0,yaw:0,speed:0};assert.ok(carFits(scene,parking,{x:1,y:0}));Object.assign(world.sites[1],parking)
const s=initialize(world,'working-base-cycle');s.van.fuel=5000
const stock=ground(s,{...scene.map.spawn[0],level:0},'Запас мастерской')
const inputs=[issue(s,stock,'salvage_01',3),issue(s,stock,'salvage_02'),issue(s,stock,'salvage_03')];rollDrops(world)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const dirs=[['d',1,1],['s',1,-1],['a',-1,-1],['w',-1,1],['ds',3,-1],['dw',-1,3],['as',1,-3],['aw',-3,1]].map(([keys,x,y])=>({keys:[...keys],x:x/Math.hypot(x,y),y:y/Math.hypot(x,y)}))
// Closed-loop real keyboard walking, not a position mutation. Use the same
// immutable geographic path to propose safe initial keyboard candidates.
async function approach(v,target,ready){
 await v.page.bringToFront()
 for(let iteration=0;iteration<50;iteration++){
  if(await ready())return
  const p={x:v.me.x,y:v.me.y,level:v.me.level},route=findRoute(scene,v.world,p,target,'walk',.35,2500)
  const goal=route?.find(q=>dist(q,p)>.24)??target
  const choices=dirs.map(d=>({...d,point:{x:p.x+d.x*.18,y:p.y+d.y*.18,level:p.level}})).filter(d=>traversable(scene,v.world,p,d.point)).sort((a,b)=>dist(a.point,goal)-dist(b.point,goal))
  assert.ok(choices.length,'real legal walking step')
  const chosen=choices[0];await v.page.keyboard.down('c');for(const k of chosen.keys)await v.page.keyboard.down(k)
  await v.wait(me=>dist(me,p)>.11,'responsive real walking controls',1700)
  for(const k of chosen.keys)await v.page.keyboard.up(k);await v.page.keyboard.up('c')
  await v.page.waitForTimeout(70)
 }
 assert.fail('could not reach actual van context')
}
await playtest({world,port:5288},async({open,read,restart})=>{
 const a=await open('base-builder',ids[0]),b=await open('base-partner',ids[1]),page=a.page
 assert.match(await page.locator('#profileProtection').textContent(),/защищён/);assert.match(await b.page.locator('#profileProtection').textContent(),/защищён/)
 assert.ok(read().profileProofs[ids[0]]&&read().profileProofs[ids[1]])
 // One habitual control preference, then use it for the actual game.
 await page.bringToFront();await page.keyboard.press('F1');await page.locator('#editBindings').click()
 for(const [action,key] of [['KeyI','o'],['KeyE','k']]){await page.locator('[data-binding="'+action+'"]').click();await page.keyboard.press(key)}
 await page.keyboard.press('F1');await page.keyboard.press('o');await page.locator('#kitList .line').first().waitFor();await page.locator('[data-rail="1"]').click()
 const pickup=a.receipts.length;await page.locator('[data-take="'+stock.id+'"]').click();await a.wait(()=>a.receipts.length>pickup&&!a.inventory?.work&&inputs.every(v=>{const state=read().store;return state.items[v.id]&&rootOf(state,state.items[v.id]).owner===ids[0]}),'physical supplies picked from shared floor');assert.equal(a.receipts.at(-1).code,'OK')
 for(const v of inputs)assert.equal(rootOf(read().store,read().store.items[v.id]).owner,ids[0])
 await page.locator('[data-rail="3"]').click();await page.locator('#kitList [data-id="curtain"]').click();await page.locator('#kitUse:enabled').waitFor();const before=a.receipts.length
 await page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>before,'real craft job',16000);assert.equal(a.receipts.at(-1).code,'OK')
 const curtain=a.receipts.at(-1).itemId;await a.wait(()=>a.inventory?.items.some(v=>v.id===curtain)&&!a.inventory.work,'physical result')
 assert.ok(inputs.slice(0,2).every(v=>!read().store.items[v.id]));await a.shot('base-craft')
 await page.locator('[data-rail="0"]').click();await page.locator('#kitList [data-id="'+curtain+'"]').click();const dropAt=a.receipts.length
 await page.locator('#kitDetail button').filter({hasText:'На землю'}).click();await a.wait(()=>a.receipts.length>dropAt,'drop for teammate');assert.equal(a.receipts.at(-1).code,'OK');await page.keyboard.press('o')
 // The partner physically collects the same instance, without the builder's custom keys.
 await b.page.bringToFront();await b.page.keyboard.press('i');await b.page.locator('#kitList .line').first().waitFor();await b.page.locator('[data-rail="1"]').click();await b.page.locator('#kitList [data-id="'+curtain+'"]').click();await b.page.locator('#kitUse').click();await b.wait(()=>b.inventory?.items.some(v=>v.id===curtain)&&!b.inventory.work&&rootOf(read().store,read().store.items[curtain]).owner===ids[1],'one shared result transferred')
 await b.page.keyboard.press('i');await a.page.bringToFront()
 await page.locator('#use').filter({hasText:'Открыть дверь'}).waitFor();await page.keyboard.press('k');await a.wait((_,w)=>w.sites[0].open,'remapped interaction opens real door')
 await approach(a,{x:900,y:911.4,level:0},()=>page.locator('#use').filter({hasText:'Сесть за руль'}).isVisible());await page.keyboard.press('k');await b.wait((_,w)=>w.driver===ids[0],'builder boards')
 await approach(b,{x:899,y:911.4,level:0},()=>b.page.locator('#use').filter({hasText:'Сесть пассажиром'}).isVisible());await b.page.keyboard.press('e');await a.wait((_,w)=>passengerSeat(w,ids[1])===1,'actual second seat')
 const start={...a.world.sites[1]};await page.bringToFront();await page.keyboard.down('s');await b.wait((p,w)=>dist(w.sites[1],start)>1.2&&Math.abs(w.sites[1].speed)>1&&dist(p,w.sites[1])<.001,'actual shared ride',10000)
 await b.shot('base-shared-ride');await page.keyboard.up('s');await a.wait((_,w)=>w.sites[1].speed===0,'safe stop');const parked={...a.world.sites[1]};assert.ok(dist(read().sites[1],parked)<.01,'confirmed parked pose saved before frame')
 const sockets=[0,0],frames=[a.frames,b.frames]
 for(const [i,v] of [a,b].entries())v.page.on('websocket',socket=>{if(new URL(socket.url()).pathname==='/play')sockets[i]++})
 await restart();await a.wait((_,w)=>sockets[0]>0&&a.frames>frames[0]&&vanCount(w)===0,'protected same profile returns',25000);await b.wait((_,w)=>sockets[1]>0&&b.frames>frames[1]&&!inVan(w,ids[1]),'partner returns',25000)
 await page.locator('#task').waitFor();await b.page.locator('#task').waitFor()
 const save=read();assert.ok(verify(save.store));assert.equal(rootOf(save.store,save.store.items[curtain]).owner,ids[1]);assert.ok(dist(save.sites[1],parked)<.01);assert.ok(save.profileProofs[ids[0]]&&save.profileProofs[ids[1]])
 await page.bringToFront();await page.locator('#leaveSession').click();await page.locator('#start').waitFor();await a.enter();await page.keyboard.press('o');await page.locator('#kitList .line').first().waitFor();await a.shot('base-returned');await page.keyboard.press('o')
 console.log('Working base: two new protected profiles; remapped controls; physical shared pickup -> craft -> transfer of same item; real doorway, walking, shared vehicle movement; saved parked van, retained ownership, reconnect and explicit re-entry with same controls')
})
