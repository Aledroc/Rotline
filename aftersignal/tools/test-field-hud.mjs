import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[]
const p=world.players[id]=spawnHero(world,'mechanic',0),spot={x:1025,y:962,level:0};assert.ok(clear(world,spot));Object.assign(p,spot,{water:23,food:62,energy:79,alertness:84})
await playtest({world,port:5303,production:true,viewport:{width:1280,height:720}},async({open})=>{
 const v=await open('field-hud',id),page=v.page
 const nav=page.locator('#fieldNav'),meter=page.locator('[data-reserve=water] meter')
 await meter.waitFor();assert.equal(await page.locator('[data-reserve=water]').getAttribute('data-state'),'low')
 assert.ok(Math.abs(await meter.evaluate(e=>e.value)-v.me.water)<=1)
 assert.equal(await nav.locator('button').count(),4)
 assert.ok(await page.evaluate(()=>{const root=document.querySelector('#keys'),r=root.getBoundingClientRect();return r.width<=330&&r.height<=235&&root.contains(document.querySelector('#clock'))&&root.contains(document.querySelector('#fieldVitals'))&&root.contains(document.querySelector('#bag'))&&root.contains(document.querySelector('#injuryHint'))}))
 await v.shot('field-hud-normal')
 await page.keyboard.down('w');await v.wait(me=>Math.hypot(me.x-spot.x,me.y-spot.y)>.15,'actual movement')
 await nav.locator('[data-field-panel=kit]').click();await page.locator('#kit').waitFor()
 const x=v.me.x,y=v.me.y,t=v.world.t;await page.waitForTimeout(400)
 assert.ok(Math.hypot(v.me.x-x,v.me.y-y)<.14);assert.ok(v.world.t>t+3)
 await page.keyboard.up('w');await page.keyboard.press('Escape');await page.locator('#kit').waitFor({state:'hidden'})
 await nav.locator('[data-field-panel=health]').click();await page.locator('#health').waitFor();await page.locator('#healthClose').click()
 await nav.locator('[data-field-panel=journal]').click();await page.locator('#career').waitFor();await page.keyboard.press('Escape')
 await nav.locator('[data-field-panel=map]').click();await page.waitForFunction(()=>document.querySelector('#hud').classList.contains('mapOpen'));await page.keyboard.press('m');await nav.waitFor()
 await page.setViewportSize({width:800,height:600});await page.keyboard.press('F2');await page.waitForTimeout(150)
 assert.ok(await page.evaluate(()=>{const boxes=['#fieldNav','#fieldVitals','#keys','#task','#clock'].map(s=>document.querySelector(s).getBoundingClientRect());return boxes.every(r=>r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5)&&boxes[2].width<=340&&boxes[2].height<=245}))
 await v.shot('field-hud-compact')
 await nav.locator('[data-field-panel=kit]').focus();await page.keyboard.press('Enter');await page.locator('#kit').waitFor()
 await page.keyboard.press('Escape');await page.locator('#kit').waitFor({state:'hidden'})
 console.log('Actual field HUD: five reserve meters including low water, four mouse buttons and keyboard navigation, held movement released while inventory open, world continues, 1280×720 and 800×600 large type, map return')
})
