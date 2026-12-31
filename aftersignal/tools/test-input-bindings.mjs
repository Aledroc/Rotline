import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[]
const entrance=scene.plans.get(world.sites[0].plan).entry
const spots=[{x:900,y:911.9,level:0},{x:1025,y:962,level:0}]
for(const [i,id] of ids.entries())Object.assign(world.players[id]=spawnHero(world,'mechanic',i),spots[i])
assert.ok(spots.every(p=>clear(world,p)))
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
await playtest({world,port:5279},async({open})=>{
 const a=await open('binding-a',ids[0]),b=await open('binding-b',ids[1])
 const p=a.page,k=p.keyboard,help=p.locator('#controlsWindow'),edit=p.locator('#bindingsPanel')
 await p.bringToFront();await k.press('F1');await help.waitFor()
 await p.locator('#editBindings').click();await edit.waitFor()
 async function bind(action,key){
  await p.locator('[data-binding="'+action+'"]').click();await k.press(key)
 }
 // Reserved keys remain offered only as original global actions. Esc cancels
 // capture, not the world or F1 itself.
 await bind('KeyE','F4');assert.match(await p.locator('#bindingStatus').innerText(),/зарезервирована/)
 await k.press('Escape');assert.ok(await help.isVisible())
 await bind('KeyE','i');await p.locator('#bindingSwap').waitFor()
 assert.equal(await p.locator('[data-binding="KeyE"]').innerText(),'E')
 await p.locator('#bindingCancel').click()
 await bind('KeyE','i');await p.locator('#bindingSwap').click()
 assert.equal(await p.locator('[data-binding="KeyE"]').innerText(),'I')
 assert.equal(await p.locator('[data-binding="KeyI"]').innerText(),'E')
 // Real distinct bindings for all the core controls.
 for(const [action,key] of [['KeyW','ArrowUp'],['KeyA','ArrowLeft'],['KeyS','ArrowDown'],['KeyD','ArrowRight'],
  ['KeyE','k'],['KeyI','o'],['KeyH','u'],['KeyJ','8'],['KeyM','9'],['ShiftLeft','6'],['KeyC','7'],['KeyZ','0']])await bind(action,key)
 assert.equal(await p.locator('[data-binding="KeyE"]').innerText(),'K')
 await a.shot('bindings-edit')
 await p.setViewportSize({width:800,height:600});await k.press('F2');await p.waitForTimeout(100)
 assert.ok(await p.evaluate(()=>{const d=document.querySelector('#controlsWindow'),r=d.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&d.scrollWidth<=d.clientWidth+2}))
 await a.shot('bindings-narrow-large');await k.press('F2');await p.setViewportSize({width:1280,height:720})
 await p.locator('#editBindings').click()
 assert.match(await p.locator('#controlGroups').innerText(),/↑ ← ↓ →/)
 assert.match(await p.locator('#controlGroups').innerText(),/K/)
 // F1 remains fixed and usable during capture.
 await p.locator('#editBindings').click();await p.locator('[data-binding="KeyE"]').click()
 await k.press('F1');await help.waitFor({state:'hidden'})
 await p.locator('#trainingCoach').filter({hasText:'↑ ← ↓ →'}).waitFor()
 await p.locator('#use').filter({hasText:/K · Открыть дверь/}).waitFor()
 // Old E cannot trigger the newly assigned action. Native tap, hold and
 // explicit current context use the same original server action key.
 await k.press('e');await p.waitForTimeout(250);assert.equal(a.world.sites[0].open,false)
 await k.press('k');await a.wait((_,w)=>w.sites[0].open,'remapped tap opened actual entrance')
 await k.down('k');await p.locator('#actions header').waitFor();await k.up('k')
 const row=await p.locator('#actions button').evaluateAll((buttons,entry)=>buttons.findIndex(x=>{const [id,op]=JSON.parse(x.dataset.choice);return id===entry&&op==='close'}),entrance)
 assert.ok(row>=0)
 await a.shot('bindings-context')
 await p.locator('#actions button').nth(row).click();await a.wait((_,w)=>!w.sites[0].open,'remapped hold menu closed actual entrance')
 // Movement and stance use canonical held codes; old W unbound.
 const from={x:a.me.x,y:a.me.y}
 await k.down('w');await p.waitForTimeout(300);await k.up('w');assert.ok(dist(a.me,from)<.08)
 await k.down('ArrowDown');await a.wait(me=>dist(me,from)>.4,'remapped arrows moved actual actor')
 await k.down('6');await a.wait(me=>me.motion.pace>4,'remapped run modifies actual gait')
 await k.up('6');await k.up('ArrowDown')
 await k.down('7');await k.down('ArrowDown');await a.wait(me=>me.motion.crouch>.25,'remapped slow stance')
 await k.up('ArrowDown');await k.up('7')
 await k.down('0');await k.down('ArrowDown');await a.wait(me=>me.motion.quiet===true,'remapped quiet stance')
 await k.up('ArrowDown');await k.up('0');await p.waitForTimeout(250)
 await k.press('i');assert.equal(await p.locator('#kit').isVisible(),false)
 await k.press('o');await p.locator('#kit').waitFor()
 await k.press('o');await p.locator('#kit').waitFor({state:'hidden'})
 await k.press('h');assert.equal(await p.locator('#health').isVisible(),false)
 await k.press('u');await p.locator('#health[open] #careMain').waitFor()
 assert.match(await p.locator('#healthReturn').innerText(),/^U вернуться/)
 await k.press('u');await p.locator('#health').waitFor({state:'hidden'})
 await k.press('8');await p.locator('#career[open] #skillList').waitFor()
 await k.press('8');await p.locator('#career').waitFor({state:'hidden'})
 await k.press('9');await p.locator('#hud.mapOpen').waitFor({state:'attached'});await a.shot('bindings-map')
 await k.press('m');assert.equal(await p.locator('#hud.mapOpen').count(),1)
 await k.press('9');await p.locator('#hud:not(.mapOpen)').waitFor({state:'attached'})
 await k.press('F4');await p.locator('#ambienceWindow[open]').waitFor();await k.press('Escape');await p.locator('#ambienceWindow').waitFor({state:'hidden'})
 // Controls are this profile's local preferences, not another player's.
 await b.page.bringToFront();const old={x:b.me.x,y:b.me.y}
 await b.page.keyboard.down('w');await b.wait(me=>dist(me,old)>.3,'second profile still uses default W');await b.page.keyboard.up('w')
 await b.page.keyboard.press('F1');await b.page.locator('#controlsWindow[open]').waitFor()
 assert.match(await b.page.locator('#controlGroups').innerText(),/W A S D/)
 await b.page.keyboard.press('Escape')
 // Actual reload restores saved keys; reset restores physical defaults.
 await p.bringToFront();await p.reload();await a.enter();await k.press('F1');await help.waitFor()
 assert.match(await p.locator('#controlGroups').innerText(),/↑ ← ↓ →/)
 await p.locator('#editBindings').click();assert.equal(await p.locator('[data-binding="KeyE"]').innerText(),'K')
 await p.locator('#bindingReset').click();assert.equal(await p.locator('[data-binding="KeyE"]').innerText(),'E')
 await p.locator('#closeControls').click();await help.waitFor({state:'hidden'})
 const resetFrom={x:a.me.x,y:a.me.y}
 await k.down('ArrowDown');await p.waitForTimeout(300);await k.up('ArrowDown');assert.ok(dist(a.me,resetFrom)<.08)
 await k.down('s');await a.wait(me=>dist(me,resetFrom)>.2,'default motion restored');await k.up('s')
 console.log('Actual remapping: reserved keys, explicit conflict swap, arrows, real E tap/hold, three gait states, H/I/J/M toggles, F1/F4/Esc, dynamic hints, independent profile, persistence/reset, narrow accessibility')
})

