import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[]
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
initialize(world)
const entry=scene.plans.get(world.sites[0].plan).entry
const ppos=p=>[p.x,p.y]
// Use the real production static bundle: Vite's development reconnect may reload the document, which is not the shipped browser client.
await playtest({world,port:5277,production:true},async({open,read,restart})=>{
 const a=await open('recover-a',ids[0]),b=await open('recover-b',ids[1])
 let aSockets=0,bSockets=0
 const observe=(v,which)=>v.page.on('websocket',socket=>{
  if(new URL(socket.url()).pathname==='/play'){
   assert.equal(new URL(socket.url()).searchParams.get('id'),v.id)
   if(which==='a')aSockets++;else bSockets++
  }
 })
 observe(a,'a');observe(b,'b')
 await a.page.bringToFront()
 await a.page.locator('#use .context-primary').filter({hasText:'Открыть дверь'}).click()
 await a.wait((_,w)=>w.geo.changes[entry]?.open,'actual door opens')
 await b.wait((_,w)=>w.geo.changes[entry]?.open,'shared door')
 const revision=a.world.geo.changes[entry].rev
 const bag=JSON.parse(JSON.stringify(a.me.bag)),start=ppos(a.me)
 const origin=await a.page.evaluate(()=>performance.timeOrigin)
 await a.page.keyboard.down('d')
 await a.wait(p=>Math.hypot(p.x-start[0],p.y-start[1])>.03,'real held movement')
 const frames=[a.frames,b.frames]
 // This resets the real server while both documents and one movement key remain active.
 await restart()
 try{await a.wait(()=>aSockets>0&&a.frames>frames[0],'automatic return in same document',25000)}catch(error){console.log('RECOVERY_DIAG',JSON.stringify({aSockets,bSockets,frames:[a.frames,b.frames],initial:frames,browser:await a.page.evaluate(()=>({origin:performance.timeOrigin,info:document.getElementById('info')?.textContent}))}));throw error}
 await b.wait(()=>bSockets>0&&b.frames>frames[1],'second automatic return',25000)
 await a.page.locator('#clock').waitFor({state:'visible'})
 await b.page.locator('#clock').waitFor({state:'visible'})
 assert.equal(await a.page.evaluate(()=>performance.timeOrigin),origin)
 assert.equal(a.world.geo.changes[entry].rev,revision)
 assert.ok(a.world.geo.changes[entry].open)
 assert.deepEqual(a.me.bag,bag)
 const still=ppos(a.me)
 await a.page.waitForTimeout(600)
 assert.deepEqual(ppos(a.me),still,'held movement must not replay')
 await a.page.keyboard.up('d')
 assert.ok(!await a.page.locator('#actions').isVisible())
 await a.shot('session-recovered')
 // Explicit menu return must not auto-join later, while the other profile stays in world.
 await a.page.bringToFront()
 await a.page.locator('#leaveSession').click()
 await a.page.locator('#start').waitFor({state:'visible'})
 await b.wait((_,w)=>!w.players[ids[0]].online,'manual leave released same profile')
 const before=aSockets
 await a.page.waitForTimeout(1500)
 assert.equal(aSockets,before)
 assert.ok(await a.page.locator('#enter').isEnabled())
 await a.shot('session-manual-menu')
 await a.enter()
 assert.ok(a.world.geo.changes[entry].open)
 assert.equal(a.world.geo.changes[entry].rev,revision)
 assert.deepEqual(a.me.bag,bag)
 // Cancel an actual scheduled retry while the server is intentionally unavailable.
 const beforeB=b.frames,beforeBConnections=bSockets
 await restart(async()=>{
  await a.page.locator('#cancelReconnect').waitFor({state:'visible'})
  await a.page.locator('#cancelReconnect').click()
  assert.ok(await a.page.locator('#enter').isEnabled())
  assert.ok(!await a.page.locator('#cancelReconnect').isVisible())
  await a.shot('session-cancelled')
 })
 const cancelled=aSockets
 await b.wait(()=>b.frames>beforeB&&bSockets>beforeBConnections,'other profile recovers after explicit cancel',25000)
 await b.page.locator('#clock').waitFor({state:'visible'})
 await a.page.waitForTimeout(1800)
 assert.equal(aSockets,cancelled)
 assert.ok(await a.page.locator('#start').isVisible())
 await b.wait((_,w)=>!w.players[ids[0]].online,'cancelled actor offline on authority')
 assert.equal(read().geo.changes[entry].rev,revision)
 assert.ok(verify(read().store))
 console.log('Two Chromium profiles: same document and profile after server restart; exact door revision and inventory, no held input replay, manual menu release, cancellation of future retries')
})
