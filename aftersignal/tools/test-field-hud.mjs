import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[]
const p=world.players[id]=spawnHero(world,'mechanic',0),spot={x:1025,y:962,level:0};assert.ok(clear(world,spot));Object.assign(p,spot,{water:23,food:62,energy:79,alertness:84})
await playtest({world,port:5303,production:true,viewport:{width:1280,height:720}},async({open})=>{
 const v=await open('field-hud',id),page=v.page
 const nav=page.locator('#fieldNav'),moodle=page.locator('[data-moodle=water]')
 await moodle.waitFor();assert.equal(await moodle.getAttribute('data-level'),'2');assert.equal(await page.locator('.moodle').count(),1)
 assert.equal(await nav.locator('button').count(),5)
 assert.ok(await page.evaluate(()=>{const root=document.querySelector('#keys'),r=root.getBoundingClientRect(),m=document.querySelector('#moodleStack').getBoundingClientRect();return r.width<=300&&r.height<=155&&root.contains(document.querySelector('#clock'))&&root.contains(document.querySelector('#bag'))&&m.right>innerWidth-20&&m.top<20}))
 await moodle.hover()
 await v.shot('moodles-normal');await moodle.click();await page.locator('#health').waitFor();await page.locator('#healthClose').click()
 await page.keyboard.down('w');await v.wait(me=>Math.hypot(me.x-spot.x,me.y-spot.y)>.15,'actual movement')
 await nav.locator('[data-field-panel=kit]').click();await page.locator('#kit').waitFor()
 const x=v.me.x,y=v.me.y,t=v.world.t;await page.waitForTimeout(400)
 assert.ok(Math.hypot(v.me.x-x,v.me.y-y)<.14);assert.ok(v.world.t>t+3)
 await page.keyboard.up('w');await page.keyboard.press('Escape');await page.locator('#kit').waitFor({state:'hidden'})
 await nav.locator('[data-field-panel=health]').click();await page.locator('#health').waitFor();await page.locator('#healthClose').click()
 await nav.locator('[data-field-panel=journal]').click();await page.locator('#career').waitFor();await page.keyboard.press('Escape')
 await nav.locator('[data-field-panel=map]').click();await page.waitForFunction(()=>document.querySelector('#hud').classList.contains('mapOpen'));await page.keyboard.press('m');await nav.waitFor()
 await page.setViewportSize({width:800,height:600});await page.keyboard.press('F2');await page.waitForTimeout(150)
 assert.ok(await page.evaluate(()=>{const boxes=['#fieldNav','#moodleStack','#keys','#task','#clock'].map(s=>document.querySelector(s).getBoundingClientRect());return boxes.every(r=>r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5)&&boxes[2].width<=340&&boxes[2].height<=245}))
 await v.shot('moodles-compact')
 const kitButton=nav.locator('[data-field-panel=kit]'),healthButton=nav.locator('[data-field-panel=health]')
 await kitButton.focus()
 await page.keyboard.press('Tab')
 assert.ok(await healthButton.evaluate(button=>button===document.activeElement),'Tab moves from inventory to health on the HUD')
 assert.equal(await page.locator('#kit').isVisible(),false,'Tab between HUD buttons keeps inventory closed')
 await page.keyboard.press('Shift+Tab')
 assert.ok(await kitButton.evaluate(button=>button===document.activeElement),'Shift+Tab returns to inventory on the HUD')
 await page.keyboard.press('Enter');await page.locator('#kit').waitFor()
 const personal=await page.locator('#kit .holdings').boundingBox(),icon=await kitButton.boundingBox()
 assert.ok(personal.x>=icon.x+icon.width,'Inventory clears the HUD rail')
 await v.shot('kit-compact')
 await page.keyboard.press('Escape');await page.locator('#kit').waitFor({state:'hidden'})
 console.log('Actual field HUD: active right-side moodles, low water tooltip, no healthy stat bars, five field icon buttons and keyboard navigation, held movement released while inventory open, world continues, 1280×720 and 800×600 large type, map return')
})
